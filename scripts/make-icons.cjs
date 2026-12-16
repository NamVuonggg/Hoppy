// Rebuilds the toolbar icons (public/icons/16, 32, 48, 128 .png) from the artist's small icon, which stays outside the repo:
//   node scripts/make-icons.cjs "<path to the artist's 512 px PNG>"      (npm run icons -- "<path>")
// Resized with macOS `sips`; the transparency is kept.
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const source = process.argv[2]
if (!source || !fs.existsSync(source)) {
  console.error('usage: node scripts/make-icons.cjs <the artist\'s small icon, a PNG>')
  process.exit(1)
}
const icons = path.resolve(__dirname, '../public/icons')
fs.mkdirSync(icons, { recursive: true })
for (const size of [16, 32, 48, 128]) execFileSync('sips', ['-z', String(size), String(size), source, '--out', path.join(icons, `${size}.png`)], { stdio: 'ignore' })
console.log('icons rebuilt from', path.basename(source))
