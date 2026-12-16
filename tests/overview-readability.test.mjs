import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const root = new URL('../public/', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
test('approved overview wording and all production-specific structures remain present', () => {
  const pages = {
    'formation/index.html': 'Maybe you learned to keep everyone happy',
    'awaken/lesson-1/index.html': 'A message goes unanswered.<br>Plans change.<br>Someone says something that hurts.',
    'awaken/lesson-2/index.html': 'Maybe someone says something that hurts your feelings',
    'see-clearly/index.html': "Someone doesn't call you back",
    'see-clearly/part-1/index.html': "I'm just a worrier",
    'see-clearly/lesson-2/index.html': 'Think about going to God after a bad day',
    'see-clearly/integration/index.html': 'You may know God can be trusted and still find yourself worrying',
    'become/index.html': 'You may know you should be patient and still snap',
    'become/live-with-god/index.html': 'Think about traffic, a difficult conversation',
    'become/practice-forms-the-person/index.html': 'At first, listening rather than defending yourself',
    'become/whole-person/index.html': 'You can believe God is trustworthy and still feel your body tense',
    'become/fruit/index.html': 'Think about something that used to ruin your whole day',
    'join/index.html': 'Think about how much energy you spend',
    'join/useful/index.html': "You don't have to become busier or more important"
  };
  for (const [path, phrase] of Object.entries(pages)) {
    const page = read(path);
    assert.ok(page.includes(phrase), path);
    assert.match(page, /class="rts-give-link" href="\/give\/"/);
  }
  const intro=read('formation/index.html');
  const integration=read('see-clearly/integration/index.html');
  const first = intro.match(/<ol class="formation-progression"[^>]*>([\s\S]*?)<\/ol>/)[1];
  const second = integration.match(/<div class="chain-lines">([\s\S]*?)<\/div>/)[1];
  assert.equal((first.match(/<li>/g)||[]).length,4);
  assert.equal((second.match(/<p>/g)||[]).length,4);
  assert.ok(first.includes('What I choose again and again'));
  assert.ok(second.includes('What you choose again and again'));
  assert.equal((intro.match(/class="journey-arrow"/g)||[]).length,3);
  assert.match(read('become/whole-person/index.html'), /whole-person-circles/);
  assert.match(read('become/fruit/index.html'), /You will know the tree<br>by its fruit/);
});
