const fs = require('node:fs');

const event = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
const owner = process.env.GITHUB_REPOSITORY_OWNER;
if (event.issue.user.login.toLowerCase() !== owner.toLowerCase()) throw Error('Only the repository owner may update the order');
if (event.issue.title !== 'Album order update') throw Error('Unexpected issue title');
const header = 'ALBUM_ORDER_V1\n';
if (!event.issue.body?.startsWith(header)) throw Error('Invalid order request');
const requested = JSON.parse(event.issue.body.slice(header.length).trim());
const existing = JSON.parse(fs.readFileSync('order.json', 'utf8'));
if (!Array.isArray(requested) || requested.length !== existing.length || new Set(requested).size !== existing.length || requested.some(id => !existing.includes(id))) throw Error('Order must include each photo exactly once');
fs.writeFileSync('order.json', JSON.stringify(requested) + '\n');
