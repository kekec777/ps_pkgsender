#!/usr/bin/env python3
"""Fixed-purpose host agent for PKGsender's PS5Upload engine upgrade.
No API endpoint passes a Docker command or image name to this agent.
"""
import json, os, re, subprocess, sys, time, urllib.request
from pathlib import Path

ROOT = Path('/srv/dev-disk-by-uuid-2d63569d-15a7-41a3-8009-e9b487095e11/dockercompose/dockerfiles/pkgsender')
STATE = ROOT / 'src' / '.engine-update'
REQUEST = STATE / 'request.json'
PROCESSING = STATE / 'processing.json'
STATUS = STATE / 'status.json'
LOG = STATE / 'engine-update.log'

def status(state, message, **extra):
    value = {'state': state, 'message': message, 'updatedAt': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), **extra}
    tmp = STATE / 'status.json.tmp'
    tmp.write_text(json.dumps(value, indent=2) + '\n')
    os.replace(tmp, STATUS)
    with LOG.open('a') as f: f.write(value['updatedAt'] + ' ' + state + ': ' + message + '\n')

def run(args, cwd=None, timeout=1800):
    result = subprocess.run(args, cwd=cwd, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=timeout)
    if result.returncode:
        msg = result.stdout[-3500:]
        raise RuntimeError(f"Command failed ({' '.join(args[:3])}): {msg}")
    return result.stdout.strip()

def run_json(args, *, label, cwd=None, timeout=1800):
    """Never turn an empty/malformed Docker response into an opaque JSONDecodeError."""
    output = run(args, cwd=cwd, timeout=timeout)
    if not output.strip():
        raise RuntimeError(f'{label}: command produced no JSON output: {" ".join(args)}. Check Docker/Compose version and service logs.')
    try:
        return json.loads(output)
    except json.JSONDecodeError as error:
        raise RuntimeError(f'{label}: invalid JSON ({error}). Output begins: {output[:900]!r}') from error

def get_container_info():
    rows = run_json(['docker', 'inspect', 'pkgsender'], label='Docker inspect')
    if not isinstance(rows, list) or not rows:
        raise RuntimeError('Docker inspect did not return PKGsender container data')
    return rows[0]

def compose_command(info):
    labels = info['Config'].get('Labels') or {}
    project = labels.get('com.docker.compose.project')
    service = labels.get('com.docker.compose.service')
    workdir = labels.get('com.docker.compose.project.working_dir')
    files = labels.get('com.docker.compose.project.config_files', '')
    if not (project and service and workdir and files):
        raise RuntimeError('PKGsender has no usable Docker Compose labels. Configure a Compose-managed service first.')
    command = ['docker', 'compose', '--project-directory', workdir, '-p', project]
    for file in files.split(','):
        file = file.strip()
        if file:
            if not Path(file).is_file():
                raise RuntimeError(f'Compose file missing: {file}')
            command.extend(['-f', file])
    conf = run_json(command + ['config', '--format', 'json'], label='Docker Compose config', cwd=workdir)
    cfg = conf.get('services', {}).get(service, {})
    if not isinstance(cfg, dict):
        raise RuntimeError(f'Compose config did not return a service named {service!r}')
    if cfg.get('image') != 'pkgsender:latest':
        raise RuntimeError(f'Compose service image must be pkgsender:latest; got {cfg.get("image")!r}. Refusing to modify deployment.')
    return command, service, workdir

def latest_version():
    req = urllib.request.Request('https://github.com/phantomptr/ps5upload/releases/latest', headers={'User-Agent':'PKGsender-Engine-Updater/1.0'})
    with urllib.request.urlopen(req, timeout=30) as resp:
        url = resp.url
    match = re.fullmatch(r'https://github\.com/phantomptr/ps5upload/releases/tag/v(\d+\.\d+\.\d+)', url)
    if not match:
        raise RuntimeError('Cannot validate latest official PS5Upload release URL: ' + url)
    return match.group(1)

def engine_version():
    try:
        with urllib.request.urlopen('http://192.168.1.202:19113/api/version', timeout=15) as resp:
            return str(json.load(resp).get('version', 'unknown'))
    except Exception:
        return 'unreachable'

def main():
    if not REQUEST.exists():
        return
    os.replace(REQUEST, PROCESSING)
    try:
        request = json.loads(PROCESSING.read_text())
        if request.get('operation') != 'update-official-ps5upload':
            raise RuntimeError('Unsupported request operation')
        status('checking', 'Inspecting running PKGsender container...')
        info = get_container_info()
        status('checking', 'Validating Docker Compose deployment...')
        cmd, service, workdir = compose_command(info)
        status('checking', 'Checking current official GitHub release...')
        version = latest_version()
        tag = 'pkgsender:engine-backup-' + time.strftime('%Y%m%d-%H%M%S', time.gmtime())
        image = 'ghcr.io/phantomptr/ps5upload-engine-webui:' + version
        status('building', f'Building PKGsender with official PS5Upload image {image}...', targetRelease='v'+version)
        run(['docker', 'image', 'tag', 'pkgsender:latest', tag], timeout=30)
        # Pinned FROM stage, not a mutable :latest tag. Keep the engine inside the image.
        try:
            run(['docker', 'build', '--pull', '--build-arg', 'PS5UPLOAD_IMAGE='+image, '-t', 'pkgsender:latest', str(ROOT)], timeout=3600)
        except Exception:
            run(['docker', 'image', 'tag', tag, 'pkgsender:latest'], timeout=30)
            raise
        status('restarting', 'Recreating PKGsender using the existing Compose networks, volumes and environment...', targetRelease='v'+version)
        try:
            run(cmd + ['up', '-d', '--no-deps', '--no-build', '--force-recreate', service], cwd=workdir, timeout=240)
            # Health: verify API returned and source container uses rebuilt image.
            for i in range(25):
                if engine_version() != 'unreachable':
                    break
                time.sleep(2)
            installed = engine_version()
            if installed == 'unreachable':
                raise RuntimeError('PS5Upload engine API did not recover after recreation')
            running = get_container_info()
            expected_image = run(['docker','image','inspect','pkgsender:latest','--format','{{.Id}}'],timeout=20)
            if running.get('Image') != expected_image:
                raise RuntimeError('Running PKGsender is not using the rebuilt image')
            status('done', f'Engine update completed. PS5Upload API reports {installed}; installed from release v{version}.', targetRelease='v'+version, installedEngine=installed, backupImage=tag)
        except Exception as error:
            status('restarting', 'Update failed. Rolling back to the previous Docker image...')
            run(['docker', 'image', 'tag', tag, 'pkgsender:latest'], timeout=30)
            run(cmd + ['up', '-d', '--no-deps', '--no-build', '--force-recreate', service], cwd=workdir, timeout=240)
            raise RuntimeError(str(error) + ' (previous image restored)')
    except Exception as error:
        status('error', str(error)[:2500])
        raise
    finally:
        PROCESSING.unlink(missing_ok=True)

if __name__ == '__main__':
    main()
