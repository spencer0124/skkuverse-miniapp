/**
 * Reads a script, the page's source or its built output, with the TypeScript
 * parser and reports the few things `check` rules need from it: the modules it
 * names, the code it builds at run time, where it navigates and which SDK
 * domains it calls. A static read: it follows no import, resolves no variable
 * and never runs the script, so a value computed at run time is invisible to it.
 */
import ts from 'typescript';
import { leavesOrigin } from './markup.ts';

/** Where in a file something sits, from 1. */
export interface Spot {
  line: number;
  column: number;
}

export interface ModuleReference extends Spot {
  specifier: string;
  via: 'import' | 'export' | 'import()' | 'require' | 'importScripts';
}

export interface Use extends Spot {
  what: string;
}

export interface ScriptFacts {
  /** Every module a literal names: static and dynamic imports, `require` and `importScripts`. */
  references: ModuleReference[];
  /** Code built from a string at run time. */
  evals: Use[];
  /** A navigation or a frame whose target is a literal URL off the page's origin. */
  navigations: Use[];
}

export function parseScript(fileName: string, text: string): ts.SourceFile {
  const kind = /\.tsx$/i.test(fileName)
    ? ts.ScriptKind.TSX
    : /\.[cm]?ts$/i.test(fileName)
      ? ts.ScriptKind.TS
      : /\.jsx$/i.test(fileName)
        ? ts.ScriptKind.JSX
        : ts.ScriptKind.JS;
  return ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, kind);
}

function spotOf(sf: ts.SourceFile, node: ts.Node): Spot {
  const { line, character } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
  return { line: line + 1, column: character + 1 };
}

/** The text of a string literal, or of a template with no `${}` in it. */
function literalText(node: ts.Node | undefined): string | undefined {
  return node !== undefined && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) ? node.text : undefined;
}

/** `a.b.c` for a chain of plain names, and undefined for anything else. */
function dotted(node: ts.Node): string | undefined {
  if (ts.isParenthesizedExpression(node)) return dotted(node.expression);
  if (ts.isIdentifier(node)) return node.text;
  if (ts.isPropertyAccessExpression(node)) {
    const left = dotted(node.expression);
    return left === undefined ? undefined : `${left}.${node.name.text}`;
  }
  return undefined;
}

const GLOBAL_OBJECT = '(?:window|self|globalThis|top|parent)';
const EVAL = new RegExp(`^(?:${GLOBAL_OBJECT}\\.)?eval$`);
const FUNCTION_CONSTRUCTOR = new RegExp(`^(?:${GLOBAL_OBJECT}\\.)?Function$`);
const TIMER = new RegExp(`^(?:${GLOBAL_OBJECT}\\.)?(?:setTimeout|setInterval)$`);
/** The page's own location, through any chain of the global objects. */
const LOCATION = new RegExp(`^(?:(?:${GLOBAL_OBJECT}|document)\\.)*location(?:\\.href)?$`);
const LOCATION_CALL = new RegExp(`^(?:(?:${GLOBAL_OBJECT}|document)\\.)*location\\.(?:assign|replace)$`);
const WINDOW_OPEN = new RegExp(`^${GLOBAL_OBJECT}\\.open$`);

/**
 * `Function("return this")`, the global-object lookup that bundled libraries
 * keep as a last resort. It builds the same code every time, which a reviewer
 * can read, so it is not what the rule is for.
 */
const isGlobalLookup = (args: readonly ts.Expression[]) => args.length === 1 && literalText(args[0]) === 'return this';

/** Whether `node` is a string literal naming a URL off the page's origin. */
const offOrigin = (node: ts.Node | undefined) => {
  const text = literalText(node);
  return text !== undefined && leavesOrigin(text);
};

/**
 * Whether a call has the shape of an element factory making an `<iframe>` of a
 * `src` off the origin: `iframe`, then a props object. The callee is not read,
 * because a bundler renames the `jsx` and `createElement` it imports.
 */
function isForeignFrameElement(args: readonly ts.Expression[]): boolean {
  const [tag, props] = args;
  if (literalText(tag) !== 'iframe' || props === undefined || !ts.isObjectLiteralExpression(props)) return false;
  return props.properties.some(
    (property) =>
      ts.isPropertyAssignment(property) &&
      (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) &&
      property.name.text === 'src' &&
      offOrigin(property.initializer),
  );
}

function isForeignFrameTag(node: ts.JsxOpeningLikeElement): boolean {
  if (!ts.isIdentifier(node.tagName) || node.tagName.text !== 'iframe') return false;
  return node.attributes.properties.some((attribute) => {
    if (!ts.isJsxAttribute(attribute) || attribute.name.getText() !== 'src') return false;
    const value = attribute.initializer;
    return offOrigin(value !== undefined && ts.isJsxExpression(value) ? value.expression : value);
  });
}

export function scriptFacts(sf: ts.SourceFile): ScriptFacts {
  const facts: ScriptFacts = { references: [], evals: [], navigations: [] };
  const reference = (specifier: ts.Node | undefined, via: ModuleReference['via'], at: ts.Node) => {
    const text = literalText(specifier);
    if (text !== undefined) facts.references.push({ specifier: text, via, ...spotOf(sf, at) });
  };
  const evaluates = (what: string, at: ts.Node) => facts.evals.push({ what, ...spotOf(sf, at) });
  const navigates = (what: string, at: ts.Node) => facts.navigations.push({ what, ...spotOf(sf, at) });

  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node)) reference(node.moduleSpecifier, 'import', node);
    else if (ts.isExportDeclaration(node)) reference(node.moduleSpecifier, 'export', node);
    else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) reference(node.moduleReference.expression, 'require', node);
    else if (ts.isCallExpression(node)) visitCall(node);
    else if (ts.isNewExpression(node)) {
      const name = dotted(node.expression);
      if (name !== undefined && FUNCTION_CONSTRUCTOR.test(name) && !isGlobalLookup(node.arguments ?? [])) evaluates('new Function()', node);
    } else if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
      const target = dotted(node.left);
      if (target !== undefined && LOCATION.test(target) && offOrigin(node.right)) navigates(`assigns ${literalText(node.right)} to ${target}`, node);
    } else if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
      if (isForeignFrameTag(node)) navigates('renders an <iframe> of another origin', node);
    }
    ts.forEachChild(node, visit);
  };

  const visitCall = (node: ts.CallExpression): void => {
    const callee = node.expression;
    const args = node.arguments;
    if (callee.kind === ts.SyntaxKind.ImportKeyword) return reference(args[0], 'import()', node);
    const name = dotted(callee);
    if (name === 'require') reference(args[0], 'require', node);
    else if (name === 'importScripts') for (const arg of args) reference(arg, 'importScripts', node);
    if (isForeignFrameElement(args)) navigates('renders an <iframe> of another origin', node);
    if (name === undefined) {
      // `(0, eval)(code)`, the form a minifier writes for an indirect eval.
      const inner = ts.isParenthesizedExpression(callee) ? callee.expression : undefined;
      if (inner !== undefined && ts.isBinaryExpression(inner) && inner.operatorToken.kind === ts.SyntaxKind.CommaToken && ts.isIdentifier(inner.right) && inner.right.text === 'eval') {
        evaluates('eval()', node);
      }
      return;
    }
    if (EVAL.test(name)) evaluates('eval()', node);
    else if (FUNCTION_CONSTRUCTOR.test(name) && !isGlobalLookup(args)) evaluates('Function()', node);
    else if (TIMER.test(name) && literalText(args[0]) !== undefined) evaluates(`${name}() with a string`, node);
    else if ((LOCATION_CALL.test(name) || WINDOW_OPEN.test(name)) && offOrigin(args[0])) navigates(`calls ${name}(${JSON.stringify(literalText(args[0]))})`, node);
  };

  visit(sf);
  return facts;
}

/** The only entry of the SDK that exports the domain namespaces. */
const SDK_ENTRY = '@skkuverse/miniapp';

/**
 * The domains of the SDK that a source file uses, each at its first use: a
 * domain it imports from the SDK's root entry by value, and then names
 * anywhere but in a type, a property name or its own declaration. `import * as
 * Sdk` is followed through `Sdk.Haptic` and `Sdk["Haptic"]`, and a named
 * re-export counts as a use.
 */
export function sdkDomainUses(sf: ts.SourceFile, domains: ReadonlySet<string>): Map<string, Spot> {
  const bound = new Map<string, string>();
  const namespaces = new Set<string>();
  const uses = new Map<string, Spot>();
  const use = (domain: string, at: ts.Node) => {
    const spot = spotOf(sf, at);
    const first = uses.get(domain);
    if (first === undefined || spot.line < first.line || (spot.line === first.line && spot.column < first.column)) uses.set(domain, spot);
  };

  for (const statement of sf.statements) {
    if (ts.isImportDeclaration(statement) && literalText(statement.moduleSpecifier) === SDK_ENTRY) {
      const clause = statement.importClause;
      if (clause === undefined || clause.isTypeOnly || clause.namedBindings === undefined) continue;
      if (ts.isNamespaceImport(clause.namedBindings)) namespaces.add(clause.namedBindings.name.text);
      else {
        for (const element of clause.namedBindings.elements) {
          const imported = (element.propertyName ?? element.name).text;
          if (!element.isTypeOnly && domains.has(imported)) bound.set(element.name.text, imported);
        }
      }
    } else if (ts.isExportDeclaration(statement) && literalText(statement.moduleSpecifier) === SDK_ENTRY) {
      if (statement.isTypeOnly || statement.exportClause === undefined || !ts.isNamedExports(statement.exportClause)) continue;
      for (const element of statement.exportClause.elements) {
        const exported = (element.propertyName ?? element.name).text;
        if (!element.isTypeOnly && domains.has(exported)) use(exported, element);
      }
    }
  }
  if (bound.size === 0 && namespaces.size === 0) return uses;

  /** Whether an identifier at `node` reads a value, rather than naming a property, a type or a declaration. */
  const readsValue = (node: ts.Identifier): boolean => {
    const parent = node.parent;
    if (ts.isPropertyAccessExpression(parent) && parent.name === node) return false;
    if (
      (ts.isPropertyAssignment(parent) ||
        ts.isPropertyDeclaration(parent) ||
        ts.isMethodDeclaration(parent) ||
        ts.isPropertySignature(parent) ||
        ts.isMethodSignature(parent) ||
        ts.isGetAccessorDeclaration(parent) ||
        ts.isSetAccessorDeclaration(parent) ||
        ts.isEnumMember(parent)) &&
      parent.name === node
    ) {
      return false;
    }
    if (ts.isImportSpecifier(parent) || ts.isImportClause(parent) || ts.isNamespaceImport(parent)) return false;
    // A type-only export is erased, so it calls nothing.
    if (ts.isExportSpecifier(parent) && (parent.isTypeOnly || parent.parent.parent.isTypeOnly)) return false;
    if (ts.isExportSpecifier(parent)) {
      // A module re-export names no local binding, and an SDK one is read above.
      if (parent.parent.parent.moduleSpecifier !== undefined) return false;
      return node === (parent.propertyName ?? parent.name);
    }
    if (ts.isTypeParameterDeclaration(parent) && parent.name === node) return false;
    if (ts.isQualifiedName(parent) || ts.isTypeQueryNode(parent) || ts.isTypeReferenceNode(parent)) return false;
    if ((ts.isParameter(parent) || ts.isVariableDeclaration(parent) || ts.isBindingElement(parent)) && parent.name === node) return false;
    if (ts.isBindingElement(parent) && parent.propertyName === node) return false;
    if (ts.isJsxAttribute(parent) && parent.name === node) return false;
    return true;
  };

  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node)) return;
    if (ts.isIdentifier(node)) {
      const domain = bound.get(node.text);
      if (domain !== undefined && readsValue(node)) use(domain, node);
    } else if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && namespaces.has(node.expression.text) && domains.has(node.name.text)) {
      use(node.name.text, node);
    } else if (ts.isElementAccessExpression(node) && ts.isIdentifier(node.expression) && namespaces.has(node.expression.text)) {
      const member = literalText(node.argumentExpression);
      if (member !== undefined && domains.has(member)) use(member, node);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return uses;
}
