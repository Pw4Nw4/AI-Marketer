// On exFAT drives Windows makes Node's readlink fail with EISDIR for ordinary files.
// Next.js expects EINVAL ("not a link") and aborts the build on anything else.
// Preloaded by the npm scripts so it is in place before Next.js captures `fs`.
const fs = require("node:fs");

const fix = (err) => {
  if (err?.code === "EISDIR") err.code = "EINVAL";
  return err;
};
const { readlink, readlinkSync } = fs;
const readlinkAsync = fs.promises.readlink;

fs.readlink = (...args) => {
  const done = args.pop();
  readlink(...args, (err, link) => done(fix(err), link));
};
fs.readlinkSync = (...args) => {
  try {
    return readlinkSync(...args);
  } catch (err) {
    throw fix(err);
  }
};
fs.promises.readlink = (...args) =>
  readlinkAsync(...args).catch((err) => {
    throw fix(err);
  });
