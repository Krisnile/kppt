'use strict';

const project = require('./project');
const build = require('./build');
const server = require('./server');
const smoke = require('./smoke');
const zip = require('./zip');

module.exports = {
  version: require('../package.json').version,
  ...project,
  ...build,
  ...server,
  ...smoke,
  ...zip,
};
