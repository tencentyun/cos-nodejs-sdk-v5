'use strict';

var fs = require('fs');
var path = require('path');
var esbuild = require('esbuild');

// Compile the upstream CommonJS entry once, so installing the SDK needs no build tools or install scripts.
var entry = require.resolve('fast-xml-parser');
var license = fs.readFileSync(path.resolve(path.dirname(entry), '../LICENSE'), 'utf8');
var version = require('../package.json').devDependencies['fast-xml-parser'];

esbuild.buildSync({
  entryPoints: [entry],
  outfile: path.resolve(__dirname, '../sdk/fast-xml-parser.js'),
  platform: 'node',
  target: 'node9',
  minify: true,
  // Node 9 provides trimLeft and util.TextDecoder, but not trimStart or a global TextDecoder.
  mangleProps: /^trimStart$/,
  mangleCache: { trimStart: 'trimLeft' },
  banner: {
    js: `/*! fast-xml-parser ${version}\n${license}*/\nvar TextDecoder = require('util').TextDecoder;`,
  },
});
