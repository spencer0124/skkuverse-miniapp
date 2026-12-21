import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

export const root = path.join(import.meta.dirname, '../../..');

const programs = new Map();

function program(file, base = root) {
  const abs = path.join(base, file);
  if (!programs.has(abs)) {
    const created = ts.createProgram([abs], {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      allowImportingTsExtensions: true,
      noEmit: true,
      skipLibCheck: true,
      strict: true,
    });
    programs.set(abs, created);
  }
  const created = programs.get(abs);
  return { checker: created.getTypeChecker(), source: created.getSourceFile(abs) };
}

function find(file, name, kinds) {
  const { checker, source } = program(file);
  let found;
  source.forEachChild((node) => {
    if (kinds.includes(node.kind) && node.name?.text === name) found = node;
    if (node.kind === ts.SyntaxKind.VariableStatement) {
      for (const declaration of node.declarationList.declarations) {
        if (kinds.includes(ts.SyntaxKind.VariableDeclaration) && declaration.name.text === name) found = declaration;
      }
    }
  });
  if (found === undefined) throw new Error(`${file} declares no ${name}. A doc reads it, so rename it there too.`);
  return { node: found, checker };
}

export function literalUnion(file, name) {
  const { node, checker } = find(file, name, [ts.SyntaxKind.TypeAliasDeclaration]);
  const type = checker.getTypeAtLocation(node);
  const members = type.isUnion() ? type.types : [type];
  const literals = members.map((member) => (member.isStringLiteral() ? member.value : undefined));
  if (literals.some((value) => value === undefined)) throw new Error(`${file}: ${name} is not a union of string literals.`);
  return literals;
}

export function stringRecord(file, name) {
  const { node } = find(file, name, [ts.SyntaxKind.VariableDeclaration]);
  let init = node.initializer;
  while (init !== undefined && (ts.isAsExpression(init) || ts.isParenthesizedExpression(init))) init = init.expression;
  if (init === undefined || !ts.isObjectLiteralExpression(init)) throw new Error(`${file}: ${name} is not an object literal.`);
  return init.properties.map((property) => {
    if (!ts.isPropertyAssignment(property) || !ts.isStringLiteralLike(property.initializer)) {
      throw new Error(`${file}: ${name} holds an entry that is not a key and a string.`);
    }
    return [property.name.getText(), property.initializer.text];
  });
}

export function numberConstant(file, name) {
  const { source } = program(file);
  let value;
  const visit = (node) => {
    const named =
      (ts.isVariableDeclaration(node) && node.name.getText() === name) ||
      (ts.isPropertyAssignment(node) && node.name.getText() === name);
    if (named && node.initializer !== undefined && ts.isNumericLiteral(node.initializer)) value = Number(node.initializer.text.replaceAll('_', ''));
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (value === undefined) throw new Error(`${file} declares no numeric ${name}.`);
  return value;
}

function summary(node) {
  const doc = node.jsDoc?.at(-1);
  if (doc === undefined) return '';
  const text = typeof doc.comment === 'string' ? doc.comment : (doc.comment ?? []).map((part) => part.text).join('');
  return text.replace(/\s+/g, ' ').trim();
}

function firstSentence(text) {
  const match = /^(.*?[.!?])(?:\s|$)/.exec(text);
  return (match ? match[1] : text).replace(/\.$/, '');
}

function describeParams(type, checker, node) {
  const props = type.getProperties();
  if (props.length === 0) return 'none';
  const parts = props.map((prop) => {
    const optional = (prop.flags & ts.SymbolFlags.Optional) !== 0 ? '?' : '';
    const propType = checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(prop, node));
    const literals = propType.isUnion() ? propType.types : [propType];
    if (literals.every((member) => member.isStringLiteral())) {
      return `${prop.name}${optional}: ${literals.map((member) => `'${member.value}'`).join(' | ')}`;
    }
    return `${prop.name}${optional}`;
  });
  return `{ ${parts.join(', ')} }`;
}

export function interfaceKeys(file, name) {
  const { node } = find(file, name, [ts.SyntaxKind.InterfaceDeclaration]);
  return node.members.map((member) => member.name.getText());
}

export function docBullets(file, name) {
  const { node } = find(file, name, [ts.SyntaxKind.TypeAliasDeclaration, ts.SyntaxKind.InterfaceDeclaration]);
  const doc = node.jsDoc?.at(-1);
  const raw = doc === undefined ? '' : typeof doc.comment === 'string' ? doc.comment : (doc.comment ?? []).map((p) => p.text).join('');
  return raw
    .split('\n')
    .map((line) => /^- `([^`]+)`: (.*)$/.exec(line.trim()))
    .filter((match) => match !== null)
    .map((match) => [match[1], match[2]]);
}

export function readText(file) {
  return fs.readFileSync(path.join(root, file), 'utf8');
}

export function readJson(file) {
  return JSON.parse(readText(file));
}

export function packages() {
  return fs
    .readdirSync(path.join(root, 'packages'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(root, 'packages', entry.name, 'package.json')))
    .map((entry) => ({ dir: `packages/${entry.name}`, manifest: readJson(`packages/${entry.name}/package.json`) }))
    .sort((a, b) => a.manifest.name.localeCompare(b.manifest.name));
}

export const published = () => packages().filter(({ manifest }) => manifest.private !== true);

function parsed(file) {
  return ts.createSourceFile(file, readText(file), ts.ScriptTarget.ES2022, true);
}

function sourceFiles(folder, base) {
  return fs
    .readdirSync(path.join(base, folder))
    .filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))
    .sort()
    .map((name) => `${folder}/${name}`);
}

const memberName = (node) => (node.name !== undefined && (ts.isIdentifier(node.name) || ts.isStringLiteralLike(node.name)) ? node.name.text : undefined);

const isFunctionValue = (node) => node !== undefined && (ts.isArrowFunction(node) || ts.isFunctionExpression(node));

function topLevelFunctions(source, checker) {
  const exportedNames = new Map();
  for (const statement of source.statements) {
    if (ts.isExportDeclaration(statement) && statement.moduleSpecifier === undefined && statement.exportClause !== undefined && ts.isNamedExports(statement.exportClause)) {
      for (const element of statement.exportClause.elements) exportedNames.set((element.propertyName ?? element.name).text, element.name.text);
    }
  }
  const hasExport = (node) => ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) === true;
  const found = new Map();
  for (const statement of source.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name !== undefined) {
      found.set(statement, { name: exportedNames.get(statement.name.text) ?? statement.name.text, symbol: checker.getSymbolAtLocation(statement.name), exported: hasExport(statement) || exportedNames.has(statement.name.text) });
    }
    if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (!ts.isIdentifier(declaration.name) || !isFunctionValue(declaration.initializer)) continue;
        found.set(declaration, { name: exportedNames.get(declaration.name.text) ?? declaration.name.text, symbol: checker.getSymbolAtLocation(declaration.name), exported: hasExport(statement) || exportedNames.has(declaration.name.text) });
      }
    }
  }
  return found;
}

function calledTops(node, bySymbol, checker) {
  const callees = new Set();
  const visit = (child) => {
    if (ts.isCallExpression(child) && ts.isIdentifier(child.expression)) {
      const target = bySymbol.get(checker.getSymbolAtLocation(child.expression));
      if (target !== undefined) callees.add(target);
    }
    ts.forEachChild(child, visit);
  };
  visit(node);
  return callees;
}

function callGraph(tops, checker) {
  const bySymbol = new Map([...tops].map(([node, top]) => [top.symbol, node]));
  return new Map([...tops.keys()].map((node) => [node, calledTops(node, bySymbol, checker)]));
}

const isObjectMember = (node) =>
  (ts.isMethodDeclaration(node) && ts.isObjectLiteralExpression(node.parent)) ||
  (ts.isPropertyAssignment(node) && ts.isObjectLiteralExpression(node.parent) && isFunctionValue(node.initializer));

function ownerName(literal, checker) {
  const type = checker.getContextualType(literal);
  const typed = type?.aliasSymbol?.name ?? type?.getSymbol()?.name;
  if (typed !== undefined) return typed.startsWith('__') ? undefined : typed;
  let up = literal.parent;
  while (up !== undefined && (ts.isAsExpression(up) || ts.isSatisfiesExpression(up) || ts.isParenthesizedExpression(up))) up = up.parent;
  return up !== undefined && ts.isVariableDeclaration(up) && ts.isIdentifier(up.name) ? up.name.text : undefined;
}

function enclosingFunction(node, tops, checker) {
  for (let up = node.parent; up !== undefined; up = up.parent) {
    if (isObjectMember(up)) {
      const owner = ownerName(up.parent, checker);
      return owner === undefined ? undefined : { member: `${owner}.${memberName(up)}()` };
    }
    if (tops.has(up)) return { top: up };
  }
  return undefined;
}

function objectMembers(source, checker) {
  const found = [];
  const visit = (node) => {
    if (isObjectMember(node)) {
      const owner = ownerName(node.parent, checker);
      if (owner !== undefined) found.push({ name: `${owner}.${memberName(node)}()`, node });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

export function registryEntries(file, name) {
  const { node, checker } = find(file, name, [ts.SyntaxKind.VariableDeclaration]);
  const { source } = program(file);
  let init = node.initializer;
  while (init !== undefined && (ts.isAsExpression(init) || ts.isSatisfiesExpression(init) || ts.isParenthesizedExpression(init))) init = init.expression;
  if (init === undefined || !ts.isArrayLiteralExpression(init)) throw new Error(`${file}: ${name} is not an array literal.`);
  const text = source.getFullText();
  const entries = new Map();
  for (const element of init.elements) {
    if (!ts.isObjectLiteralExpression(element)) throw new Error(`${file}: ${name} holds an element that is not an object literal.`);
    const property = (key) => element.properties.find((candidate) => ts.isPropertyAssignment(candidate) && candidate.name.getText() === key);
    const entryName = property('name')?.initializer;
    const guard = property('guard')?.initializer;
    if (entryName === undefined || !ts.isStringLiteralLike(entryName) || guard === undefined) throw new Error(`${file}: an entry of ${name} has no literal name or no guard.`);
    const returned = checker.getTypeAtLocation(guard).getCallSignatures()[0]?.getReturnType();
    if (returned === undefined) throw new Error(`${file}: the guard of ${entryName.text} is not a function.`);
    const comment = (ts.getLeadingCommentRanges(text, element.pos) ?? []).map((range) => text.slice(range.pos, range.end)).filter((raw) => raw.startsWith('/**')).at(-1) ?? '';
    const doc = comment.replace(/^\/\*\*|\*\/$/g, '').split('\n').map((line) => line.replace(/^\s*\* ?/, '')).join(' ').replace(/\s+/g, ' ').trim();
    entries.set(entryName.text, { params: describeParams(checker.getNonNullableType(returned), checker, guard), doc: firstSentence(doc) });
  }
  return entries;
}

export function methodSenders(file, base = root, callees = ['notify']) {
  return sendersIn([file], base, callees);
}

export function folderMethodSenders(folder, base = root, callees = ['notify']) {
  return sendersIn(sourceFiles(folder, base), base, callees);
}

function sendersIn(files, base, callees) {
  const found = new Map();
  for (const file of files) {
    const { source, checker } = program(file, base);
    const tops = topLevelFunctions(source, checker);
    const edges = callGraph(tops, checker);
    const bySymbol = new Map([...tops].map(([node, top]) => [top.symbol, node]));
    const members = objectMembers(source, checker);
    const reaches = (from, target) => {
      const seen = new Set();
      const walk = (node) => {
        if (node === target) return true;
        if (seen.has(node)) return false;
        seen.add(node);
        return [...edges.get(node)].some((callee) => !tops.get(callee).exported && walk(callee));
      };
      return walk(from);
    };
    const visit = (node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && callees.includes(node.expression.text) && node.arguments[0] !== undefined && ts.isStringLiteralLike(node.arguments[0])) {
        const where = enclosingFunction(node, tops, checker);
        const names = [];
        if (where?.member !== undefined) names.push(where.member);
        if (where?.top !== undefined) {
          for (const [candidate, top] of tops) if (top.exported && reaches(candidate, where.top)) names.push(`${top.name}()`);
          for (const { name, node: member } of members) {
            const helpers = [...calledTops(member, bySymbol, checker)].filter((helper) => !tops.get(helper).exported);
            if (helpers.some((helper) => reaches(helper, where.top))) names.push(name);
          }
        }
        const method = node.arguments[0].text;
        if (names.length === 0) {
          throw new Error(`${node.expression.text}('${method}', ...) in ${file} sits in a function docs-gen cannot name. Move the call into an exported function, a private function an exported one calls, or a method of a typed object.`);
        }
        found.set(method, [...new Set([...(found.get(method) ?? []), ...names])]);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return found;
}
