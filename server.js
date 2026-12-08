// Entry point. Checks the Node version before loading anything that needs a newer one.
const major = Number(process.versions.node.split('.')[0]);
if (major < 22) {
  console.error(`Animation Studio needs Node.js 22 or later, but this is Node ${process.version}. Install the current LTS from https://nodejs.org and try again.`);
  process.exit(1);
}
const { main } = await import('./server/main.js');
await main();
