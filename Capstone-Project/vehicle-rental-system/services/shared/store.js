'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DATA_DIR } = require('./config');

class JsonStore {
  constructor(filename, initialDataFn) {
    this.filePath = path.join(DATA_DIR, filename);
    this.initialDataFn = initialDataFn;
    this.ensureReady();
  }

  ensureReady() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(this.filePath)) {
      const seed = typeof this.initialDataFn === 'function' ? this.initialDataFn() : {};
      this.write(seed);
    }
  }

  read() {
    this.ensureReady();
    const raw = fs.readFileSync(this.filePath, 'utf8');
    return JSON.parse(raw);
  }

  write(data) {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.filePath);
    return data;
  }

  update(mutatorFn) {
    const data = this.read();
    const result = mutatorFn(data);
    this.write(data);
    return result !== undefined ? result : data;
  }
}

module.exports = { JsonStore };
