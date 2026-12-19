#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const t = require('@babel/types');
const generate = require('@babel/generator').default;

const SRC_DIR = path.join(process.cwd(), 'src');
const EXCLUDED_PREFIXES = [
  path.join(SRC_DIR, 'RivalarcUI', 'assets', 'icons'),
];

const COMPONENT_MAPPINGS = {
  RView: {
    backgroundColor: 'bg',
    width: 'w',
    height: 'h',
    minWidth: 'minW',
    maxWidth: 'maxW',
    minHeight: 'minH',
    maxHeight: 'maxH',
    position: 'position',
    top: 'top',
    right: 'right',
    bottom: 'bottom',
    left: 'left',
    zIndex: 'zIndex',
    overflow: 'overflow',
    flex: 'flex',
    flexGrow: 'grow',
    flexShrink: 'shrink',
    flexBasis: 'basis',
    alignSelf: 'self',
    justifyContent: 'justify',
    alignItems: 'items',
    borderWidth: 'bw',
    borderColor: 'bc',
    borderRadius: 'br',
    margin: 'm',
    marginTop: 'mt',
    marginBottom: 'mb',
    marginLeft: 'ml',
    marginRight: 'mr',
    marginHorizontal: 'mx',
    marginVertical: 'my',
    padding: 'p',
    paddingTop: 'pt',
    paddingBottom: 'pb',
    paddingLeft: 'pl',
    paddingRight: 'pr',
    paddingHorizontal: 'px',
    paddingVertical: 'py',
    gap: 'gap',
    opacity: 'opacity',
  },
  RText: {
    textAlign: 'align',
    color: 'color',
    fontWeight: 'weight',
    opacity: 'opacity',
    letterSpacing: 'letterSpacing',
    lineHeight: 'lineHeight',
    textTransform: 'transform',
  },
  RTouch: {
    width: 'w',
    height: 'h',
    minWidth: 'minW',
    maxWidth: 'maxW',
    minHeight: 'minH',
    maxHeight: 'maxH',
    position: 'position',
    top: 'top',
    right: 'right',
    bottom: 'bottom',
    left: 'left',
    zIndex: 'zIndex',
    overflow: 'overflow',
    opacity: 'opacity',
    flex: 'flex',
  },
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

const getJSXName = (nameNode) => {
  if (t.isJSXIdentifier(nameNode)) {
    return nameNode.name;
  }
  return null;
};

const getObjectKeyName = (keyNode) => {
  if (t.isIdentifier(keyNode)) {
    return keyNode.name;
  }
  if (t.isStringLiteral(keyNode)) {
    return keyNode.value;
  }
  return null;
};

const toJSXAttributeValue = (node) => {
  const value = t.cloneNode(node, true);

  if (t.isBooleanLiteral(value)) {
    return value.value ? null : t.jsxExpressionContainer(value);
  }

  if (t.isStringLiteral(value)) {
    return t.jsxExpressionContainer(value);
  }

  if (t.isNumericLiteral(value)) {
    return t.jsxExpressionContainer(value);
  }

  return t.jsxExpressionContainer(value);
};

const extractFromObjectExpression = (objExpr, componentName, extracted) => {
  const mapping = COMPONENT_MAPPINGS[componentName];
  if (!mapping) {
    return objExpr;
  }

  const keptProps = [];

  for (const prop of objExpr.properties) {
    if (!t.isObjectProperty(prop) || prop.computed) {
      keptProps.push(prop);
      continue;
    }

    const keyName = getObjectKeyName(prop.key);
    if (!keyName) {
      keptProps.push(prop);
      continue;
    }

    const mappedProp = mapping[keyName];
    if (!mappedProp) {
      keptProps.push(prop);
      continue;
    }

    if (
      componentName === 'RTouch' &&
      keyName === 'width' &&
      t.isStringLiteral(prop.value) &&
      prop.value.value === '100%'
    ) {
      extracted.push({ name: 'fullWidth', value: t.booleanLiteral(true) });
      continue;
    }

    extracted.push({
      name: mappedProp,
      value: prop.value,
    });
  }

  if (keptProps.length === 0) {
    return null;
  }

  return t.objectExpression(keptProps);
};

const processStyleExpression = (expr, componentName, extracted) => {
  if (t.isObjectExpression(expr)) {
    return extractFromObjectExpression(expr, componentName, extracted);
  }

  if (t.isArrayExpression(expr)) {
    const nextElements = [];
    for (const element of expr.elements) {
      if (!element) {
        continue;
      }

      if (t.isObjectExpression(element)) {
        const nextObject = extractFromObjectExpression(element, componentName, extracted);
        if (nextObject) {
          nextElements.push(nextObject);
        }
        continue;
      }

      nextElements.push(element);
    }

    if (nextElements.length === 0) {
      return null;
    }

    return t.arrayExpression(nextElements);
  }

  return expr;
};

const attrNameSet = (openingElement) => {
  const names = new Set();
  for (const attr of openingElement.attributes) {
    if (t.isJSXAttribute(attr) && t.isJSXIdentifier(attr.name)) {
      names.add(attr.name.name);
    }
  }
  return names;
};

const addExtractedAttributes = (openingElement, extracted) => {
  const existing = attrNameSet(openingElement);

  for (const item of extracted) {
    if (!item || !item.name || existing.has(item.name)) {
      continue;
    }

    const valueNode = toJSXAttributeValue(item.value);
    openingElement.attributes.push(
      t.jsxAttribute(t.jsxIdentifier(item.name), valueNode)
    );
    existing.add(item.name);
  }
};

const transformFile = (filePath) => {
  const code = fs.readFileSync(filePath, 'utf8');
  const ast = parser.parse(code, {
    sourceType: 'module',
    plugins: ['jsx'],
  });

  let changed = false;

  traverse(ast, {
    JSXOpeningElement(pathNode) {
      const componentName = getJSXName(pathNode.node.name);
      if (!componentName || !COMPONENT_MAPPINGS[componentName]) {
        return;
      }

      const styleAttrIndex = pathNode.node.attributes.findIndex(
        (attr) =>
          t.isJSXAttribute(attr) &&
          t.isJSXIdentifier(attr.name) &&
          attr.name.name === 'style'
      );

      if (styleAttrIndex < 0) {
        return;
      }

      const styleAttr = pathNode.node.attributes[styleAttrIndex];
      if (!t.isJSXAttribute(styleAttr) || !styleAttr.value) {
        return;
      }

      if (!t.isJSXExpressionContainer(styleAttr.value)) {
        return;
      }

      const extracted = [];
      const nextStyleExpr = processStyleExpression(
        styleAttr.value.expression,
        componentName,
        extracted
      );

      if (extracted.length === 0) {
        return;
      }

      addExtractedAttributes(pathNode.node, extracted);

      if (nextStyleExpr === null) {
        pathNode.node.attributes.splice(styleAttrIndex, 1);
      } else {
        styleAttr.value = t.jsxExpressionContainer(nextStyleExpr);
      }

      changed = true;
    },
  });

  if (!changed) {
    return false;
  }

  const output = generate(ast, {
    retainLines: true,
    jsescOption: { minimal: true },
  }, code).code;

  fs.writeFileSync(filePath, output, 'utf8');
  return true;
};

const files = getAllJsFiles(SRC_DIR);
let changedCount = 0;

for (const filePath of files) {
  if (transformFile(filePath)) {
    changedCount += 1;
    console.log(`updated: ${path.relative(process.cwd(), filePath)}`);
  }
}

console.log(`migration complete. files changed: ${changedCount}`);
