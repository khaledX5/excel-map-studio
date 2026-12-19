export const $ = (id) => document.getElementById(id);

export function element(tag, props = {}, children = []) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  element('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const fileName = (name) => name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'map';
