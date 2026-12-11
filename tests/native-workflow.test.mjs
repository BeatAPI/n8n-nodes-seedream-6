import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('native HTTP workflow uses BeatAPI /v1/images/tasks and seedream-5.5', () => {
  const raw = fs.readFileSync(new URL('../workflows/seedream-6-native-http-workflow.json', import.meta.url), 'utf8');
  const wf = JSON.parse(raw);
  assert.ok(Array.isArray(wf.nodes) && wf.nodes.length >= 3);
  assert.ok(raw.includes('https://api.beatapi.io/v1/images/tasks'));
  assert.ok(raw.includes('seedream-5.5'));
  assert.ok(!raw.includes('/dashboard/apikeys'));
  assert.ok(!raw.includes('"={{ $json.prompt }}"'));
  const setNode = wf.nodes.find((n) => n.type === 'n8n-nodes-base.set' && n.parameters?.assignments?.assignments?.some((a) => a.name === 'BEATAPI_MODEL'));
  assert.ok(setNode, 'Missing settings node with BEATAPI_MODEL');
  const modelAssign = setNode.parameters.assignments.assignments.find((a) => a.name === 'BEATAPI_MODEL');
  assert.equal(modelAssign.value, 'seedream-5.5');
});
