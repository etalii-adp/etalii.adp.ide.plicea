/* The hosting services the wizard and Manage Remotes offer (etalii.adp spec 106, T007, research R2): every backend's
   wizard has the four, each pattern makes the address the service documents for a clone over HTTPS, and a
   repository's name is made of a project's name. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { projectWizard } from '../../src/core/service/common/catalogue';
import { addressRefusal, filled, repositoryName } from '../../src/core/storage/remotes';

test('the wizard offers GitHub, Azure DevOps, GitLab and Bitbucket, each making the address it documents', () => {
  const hosting = projectWizard().hosting;
  assert.deepEqual(
    hosting.map(service => `${service.name}: ${service.asks.join(' ')}`),
    [
      'GitHub: owner name',
      'Azure DevOps: organization project name',
      'GitLab: namespace name',
      'Bitbucket: workspace name',
    ],
  );
  const fields = {
    owner: 'dana-lee',
    organization: 'contoso',
    project: 'Grid Platform',
    namespace: 'grid/team',
    workspace: 'contoso',
    name: repositoryName('Atlas Platform'),
  };
  const of = (id: string) =>
    present(
      hosting.find(service => service.id === id),
      'the one asked of hosting',
    );
  assert.deepEqual(
    hosting.map(service => filled(service.address, fields)),
    [
      'https://github.com/dana-lee/Atlas-Platform.git',
      'https://dev.azure.com/contoso/Grid%20Platform/_git/Atlas-Platform',
      'https://gitlab.com/grid%2Fteam/Atlas-Platform.git',
      'https://bitbucket.org/contoso/Atlas-Platform.git',
    ],
  );
  assert.equal(filled(of('github').newPage, fields), 'https://github.com/new?name=Atlas-Platform&owner=dana-lee');
  /* every address made is one a remote may have, and none holds a credential */
  for (const service of hosting) {
    assert.equal(addressRefusal(filled(service.address, fields)), '', service.name);
    assert.ok(service.tokenPage.startsWith('https://') && service.username, service.name);
  }
  /* a field that is not given stays to be typed */
  assert.equal(filled(of('github').address, { name: 'x' }), 'https://github.com/{owner}/x.git');
  assert.equal(filled(of('github').address, { owner: '', name: 'x' }), 'https://github.com/{owner}/x.git');
});

test('a repository is named after its project as every service takes a name', () => {
  assert.deepEqual(
    ['Atlas Platform', '  Smart   Charging Strategy ', 'Café & Co (2026)', '.hidden', 'a_b.c-d'].map(repositoryName),
    ['Atlas-Platform', 'Smart-Charging-Strategy', 'Caf-Co-2026', 'hidden', 'a_b.c-d'],
  );
});
