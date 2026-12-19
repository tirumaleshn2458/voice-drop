#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const t = require('@babel/types');

const SRC_DIR = path.join(process.cwd(), 'src');
const EXCLUDED_PREFIXES = [
  path.join(SRC_DIR, 'RivalarcUI', 'assets', 'icons'),
];

const BANNED_INLINE_STYLE_KEYS = {
  RView: new Set([
    'backgroundColor',
    'width', 'height', 'minWidth', 'maxWidth', 'minHeight', 'maxHeight',
    'position', 'top', 'right', 'bottom', 'left', 'zIndex', 'overflow',
    'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf',
    'justifyContent', 'alignItems',
    'borderWidth', 'borderColor', 'borderRadius',
    'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical',
    'padding', 'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight', 'paddingHorizontal', 'paddingVertical',
    'gap', 'opacity',
  ]),
  RText: new Set(['textAlign', 'opacity', 'letterSpacing', 'lineHeight', 'textTransform', 'color', 'fontWeight']),
  RTouch: new Set([
    'width', 'height', 'minWidth', 'maxWidth', 'minHeight', 'maxHeight',
    'position', 'top', 'right', 'bottom', 'left', 'zIndex', 'overflow',
    'opacity', 'flex',
  ]),
};

const getAllJsFiles = (dir) => {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const abs = path.join(dir, entry.name);

    if (EXCLUDED_PREFIXES.some((prefix) => abs.startsWith(prefix))) {
      continue;
    }

    if (entry.isDirectory()) {
      files.push(...getAllJsFiles(abs));
      continue;
    }

    if (entry.isFile() && entry.name.endsWith('.js')) {
      files.push(abs);
    }
  }

  return files;
};

const getJSXName = (nameNode) => (t.isJSXIdentifier(nameNode) ? nameNode.name : null);

const getObjectKeyName = (keyNode) => {
  if (t.isIdentifier(keyNode)) {
    return keyNode.name;
  }
  if (t.isStringLiteral(keyNode)) {
    return keyNode.value;
  }
  return null;
};

const collectBannedFromObjectExpr = (objExpr, bannedSet, out) => {
  for (const prop of objExpr.properties) {
    if (!t.isObjectProperty(prop) || prop.computed) {
      continue;
    }
    const keyName = getObjectKeyName(prop.key);
    if (!keyName) {
      continue;
    }
    if (bannedSet.has(keyName)) {
      out.push({ key: keyName, loc: prop.loc?.start || objExpr.loc?.start || null });
    }
  }
};

const collectViolationsInStyle = (styleExpr, bannedSet, out) => {
  if (t.isObjectExpression(styleExpr)) {
    collectBannedFromObjectExpr(styleExpr, bannedSet, out);
    return;
  }

  if (t.isArrayExpression(styleExpr)) {
    for (const element of styleExpr.elements) {
      if (!element) continue;
      if (t.isObjectExpression(element)) {
        collectBannedFromObjectExpr(element, bannedSet, out);
      }
    }
  }
};

const fileViolations = [];
const files = getAllJsFiles(SRC_DIR);

for (const filePath of files) {
  const code = fs.readFileSync(filePath, 'utf8');
  const ast = parser.parse(code, {
    sourceType: 'module',
    plugins: ['jsx'],
  });

  traverse(ast, {
    JSXOpeningElement(pathNode) {
      const componentName = getJSXName(pathNode.node.name);
      if (!componentName || !BANNED_INLINE_STYLE_KEYS[componentName]) {
        return;
      }

      const styleAttr = pathNode.node.attributes.find(
        (attr) =>
          t.isJSXAttribute(attr) &&
          t.isJSXIdentifier(attr.name) &&
          attr.name.name === 'style' &&
          t.isJSXExpressionContainer(attr.value)
      );

      if (!styleAttr || !t.isJSXExpressionContainer(styleAttr.value)) {
        return;
      }

      const hits = [];
      collectViolationsInStyle(
        styleAttr.value.expression,
        BANNED_INLINE_STYLE_KEYS[componentName],
        hits
      );

      if (hits.length === 0) {
        return;
      }

      const rel = path.relative(process.cwd(), filePath);
      for (const hit of hits) {
        const line = hit.loc?.line || pathNode.node.loc?.start?.line || 1;
        fileViolations.push(`${rel}:${line} ${componentName} inline style uses '${hit.key}'`);
      }
    },
  });
}

if (fileViolations.length > 0) {
  console.error('RivalarcUI inline style guard violations found:\n');
  for (const violation of fileViolations) {
    console.error(`- ${violation}`);
  }
  process.exit(1);
}

console.log('RivalarcUI inline style guard: no violations found.');
