import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { brandName, brandNameReplacer } from '../../shared/brandName.js';
import { renderSeoHtml } from '../../shared/seo.js';
import { sectionForAdminPath } from '../../shared/adminAccess.js';

test.each(['ViNexus', 'Vinexus', 'Vi Nexus', 'VINEXUS', 'VI NEXUS', 'vi nexus', 'Vi  Nexus', 'VI Nexus'])('writes %s as VI Nexus', name => {
  expect(brandName(`Welcome to ${name}.`)).toBe('Welcome to VI Nexus.');
});

test('leaves addresses, emails, identifiers and bank records unchanged', () => {
  for (const value of ['vinexus', 'https://Vinexus.in/a', 'Visit www.Vinexus.in', 'sales@Vinexus.in', 'Vinexus2024@gmail.com', 'vinexus/banners/a', 'about-vinexus', 'Vinexus.png', null, 5]) expect(brandName(value)).toBe(value);
  expect(JSON.stringify({ accountName: 'VI NEXUS', title: '<a href="https://vinexus.in">Vinexus</a>' }, brandNameReplacer))
    .toBe(JSON.stringify({ accountName: 'VI NEXUS', title: '<a href="https://vinexus.in">VI Nexus</a>' }));
});

test('no other spelling is left in the website source', () => {
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'frontend/src', 'frontend/public', 'frontend/index.html', 'backend/src', 'shared'], { encoding: 'utf8' })
    .trim().split('\n').filter(file => /\.(?:jsx?|html|svg|webmanifest|css)$/.test(file) && file !== 'shared/posBilling.js');
  expect(files.filter(file => /ViNexus|Vinexus|Vi Nexus|VINEXUS|VI NEXUS/.test(readFileSync(file, 'utf8')))).toEqual([]);
});

test('server-rendered pages use the saved logo and correct stored names', () => {
  const html = readFileSync('frontend/index.html', 'utf8');
  const output = renderSeoHtml(html, { pathname: '/content/pages/about', status: 200, page: { title: 'About Vinexus', content: '<p>ViNexus in Kota</p>' }, settings: { websiteName: 'Vinexus', logo: { url: 'https://cdn.example.test/new.webp' } } });
  expect(output).toContain('<title>About VI Nexus | VI Nexus</title>');
  expect(output).toContain('VI Nexus in Kota');
  expect(output).toContain('"logo": "https://cdn.example.test/new.webp"');
  expect(output).not.toContain('https://vinexus.in/logo.png');
});

test('the logo page follows the website settings permission', () => {
  expect(sectionForAdminPath('/admin/cms/website-logo')).toBe('website-settings');
});
