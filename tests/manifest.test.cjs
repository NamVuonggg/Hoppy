// The manifest says what the code does: nothing runs on any page by itself, the extension asks for little, and capturing every page
// is an OPTIONAL permission asked at the click that needs it.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')

const root = path.resolve(__dirname, '..')
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/manifest.json'), 'utf8'))

test('no content script and no host access up front: the picker is injected on demand, into the page the person is capturing', () => {
  assert.equal(manifest.content_scripts, undefined)
  assert.equal(manifest.host_permissions, undefined)
  assert.equal(manifest.web_accessible_resources, undefined)
  assert.equal(manifest.externally_connectable, undefined)
})

test('required permissions: the side panel, storage, scripting + activeTab (for the page being captured), the right-click menu, and reading an image off the clipboard', () => {
  assert.deepEqual([...manifest.permissions].sort(), ['activeTab', 'clipboardRead', 'contextMenus', 'scripting', 'sidePanel', 'storage'])
  assert.ok(!manifest.permissions.includes('tabs') && !manifest.permissions.includes('downloads') && !manifest.permissions.includes('unlimitedStorage'))
})

test('capturing any page (for the panel\'s own buttons) is an optional permission, nothing else is', () => {
  assert.deepEqual(manifest.optional_host_permissions, ['<all_urls>'])
  assert.equal(manifest.optional_permissions, undefined)
})

test('the shortcuts: capture an area has a default key (Alt+Shift+S, a modifier Chrome accepts), capture the visible page has none to take', () => {
  assert.equal(manifest.commands['capture-area'].suggested_key.default, 'Alt+Shift+S')
  assert.ok(manifest.commands['capture-area'].description)
  assert.ok(manifest.commands['capture-visible'].description)
  assert.equal(manifest.commands['capture-visible'].suggested_key, undefined)
  assert.deepEqual(Object.keys(manifest.commands).sort(), ['capture-area', 'capture-visible'])
})

test('a clean MV3 package: worker, side panel, icons that exist, strict CSP, the toolbar opens the panel', () => {
  assert.equal(manifest.manifest_version, 3)
  assert.equal(manifest.name, 'Hoppy')
  assert.equal(manifest.background.service_worker, 'background.js')
  assert.equal(manifest.side_panel.default_path, 'sidepanel.html')
  assert.equal(manifest.options_ui, undefined, 'settings live in the side panel, not in a tab in the middle of the screen')
  assert.equal(manifest.action.default_popup, undefined, 'the toolbar button opens the side panel, not a popup')
  assert.ok(fs.existsSync(path.join(root, 'sidepanel.html')))
  for (const file of [...Object.values(manifest.icons), ...Object.values(manifest.action.default_icon)]) assert.ok(fs.existsSync(path.join(root, 'public', file)), file)
  assert.match(manifest.content_security_policy.extension_pages, /script-src 'self'/)
  assert.doesNotMatch(manifest.content_security_policy.extension_pages, /unsafe/)
})

test('the worker injects exactly the file the picker is built to (vite.content.config.ts → select.js)', () => {
  assert.match(fs.readFileSync(path.join(root, 'src/background.ts'), 'utf8'), /files: \['select\.js'\]/)
  assert.match(fs.readFileSync(path.join(root, 'vite.content.config.ts'), 'utf8'), /fileName: \(\) => 'select\.js'/)
})
