const {test} = require('node:test');
const assert = require('node:assert/strict');
const {artwork, storeArtwork, serialMatches} = require('../src/cover-match');

const wrong = 'https://image.api.playstation.com/example.jpg';
const unrelated = ['3 on 3 Soccer', 'Kitten', 'Vice Mayhem'].map(name => ({ name, image: wrong }));
for (const [id, entry] of Object.entries(artwork)) {
  test(entry.title, () => {
    const record = { name: entry.title, id: 'UP1004-' + id + '_00-EXAMPLE', images: [{url:entry.url}] };
    const results = [...unrelated, record];
    assert.equal(storeArtwork(results, {id}), entry.url);
    assert.equal(storeArtwork(results, {title:entry.title}), entry.url);
    assert.equal(storeArtwork(unrelated, {title:entry.title}), null);
    assert.equal(storeArtwork({name:entry.title, related:unrelated}, {title:entry.title}), null);
    assert.deepEqual(serialMatches('<a href="/games/1">Vice Mayhem</a>', entry.title), []);
  });
}
test('distinguish sequels and title IDs', () => {
  const games = [{name:'Grand Theft Auto IV', id:'PPSA035270', image:wrong}];
  assert.equal(storeArtwork(games, {title:'GTA 3'}), null);
  assert.equal(storeArtwork(games, {id:'PPSA03527'}), null);
  assert.equal(storeArtwork([{name:'Grand Theft Auto III', image:wrong}], {title:'GTA 3'}), wrong);
});
