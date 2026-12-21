/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { Style, CSSStyle } from './StyleRuntime';
import { PluginKey, type EditorState } from '@tiptap/pm/state';
import {
  RESERVED_STYLE_NONE,
  RESERVED_STYLE_NONE_NUMBERING,
} from './customStyleConstants';
import { DEFAULT_STYLE } from './Constants';

/**
 * State owned by {@link CustomstylePlugin}. Styles are synchronous editor
 * configuration: the initial list is supplied when the plugin is constructed
 * and later replacements are applied through transactions carrying the
 * plugin's command meta.
 */
export type CustomStylePluginState = {
  styles: Style[];
  canEditStyles: boolean;
  hideNumbering: boolean;
};

/**
 * Plugin key for the CustomstylePlugin. The plugin state is the authoritative
 * style list for commands, menus, and plugin-aware rendering.
 */
export const CUSTOMSTYLE_PLUGIN_KEY = new PluginKey<
  CustomStylePluginState | undefined
>('CustomstylePlugin');

/**
 * Read the complete custom-style plugin state from editor state.
 *
 * @param state The current editor state.
 * @returns The plugin state, or `undefined` when no CustomstylePlugin is
 *   present.
 */
export function getCustomStylePluginState(
  state: EditorState | undefined
): CustomStylePluginState | undefined {
  return state ? CUSTOMSTYLE_PLUGIN_KEY.getState(state) : undefined;
}

/**
 * Read the custom style list from editor state.
 *
 * @param state The current editor state.
 * @returns The configured style list, or an empty array when no
 *   CustomstylePlugin is present.
 */
export function getCustomStylesFromState(state: EditorState): Style[] {
  return getCustomStylePluginState(state)?.styles ?? [];
}

/**
 * Whether the custom-style plugin allows style editing.
 *
 * @param state The current editor state.
 * @returns True when style editing was enabled in the plugin configuration.
 */
export function canEditCustomStyles(state: EditorState | undefined): boolean {
  return getCustomStylePluginState(state)?.canEditStyles ?? false;
}

/**
 * Whether automatic numbering is hidden by the plugin configuration.
 *
 * @param state The current editor state.
 * @returns True when numbering is hidden.
 */
export function isCustomStyleNumberingHidden(
  state: EditorState | undefined
): boolean {
  return getCustomStylePluginState(state)?.hideNumbering ?? false;
}

/** A style source accepted by the lookup helpers. */
export type CustomStyleSource =
  | EditorState
  | readonly Style[]
  | CustomStylePluginState
  | undefined;

type RenderStyleState = {
  customStyles: Style[];
  hideNumbering: boolean;
};

const renderState: RenderStyleState = {
  customStyles: [],
  hideNumbering: false,
};

// O(1) lookup cache for style-by-name. Rebuilt whenever the render style list
// changes. Editor-aware code passes an EditorState/list explicitly; this cache
// exists because ProseMirror schema `toDOM` callbacks do not receive state.
let styleByNameMap = new Map<string, Style>();

// Cache invalidation callbacks — other modules register to be notified
// when the style list changes so they can clear their own caches.
let styleCacheInvalidators: (() => void)[] = [];

function normalizeStyleName(styleName: string): string {
  return styleName.toUpperCase();
}

function rebuildStyleByNameMap(styles: readonly Style[]): void {
  styleByNameMap = new Map<string, Style>();
  for (const style of styles) {
    if (style?.styleName) {
      styleByNameMap.set(normalizeStyleName(style.styleName), style);
    }
  }
}

export function invalidateStyleCache(): void {
  for (const fn of styleCacheInvalidators) {
    fn();
  }
}

export function registerStyleCacheInvalidator(fn: () => void): () => void {
  styleCacheInvalidators.push(fn);
  return () => {
    styleCacheInvalidators = styleCacheInvalidators.filter((f) => f !== fn);
  };
}

/**
 * Normalize an externally supplied style list. The editor owns the array it
 * stores in plugin state, so later caller-side mutation cannot accidentally
 * change rendering without a command transaction.
 *
 * @param styles Styles supplied in plugin configuration or by a command.
 * @returns A copied list containing entries with usable style names.
 */
export function normalizeCustomStyles(
  styles: readonly Style[] | undefined | null
): Style[] {
  if (!Array.isArray(styles)) {
    return [];
  }
  return styles
    .filter(
      (style): style is Style =>
        !!style && typeof style.styleName === 'string' && style.styleName.length > 0
    )
    .map((style) => ({
      ...style,
      styles: style.styles ? { ...style.styles } : undefined,
    }));
}

/**
 * Synchronize the schema-rendering fallback cache with plugin state.
 * ProseMirror `toDOM` serialization callbacks do not receive editor state;
 * editor nodeViews use plugin state directly, while this mirror keeps schema
 * serialization and legacy non-view rendering paths consistent with the most
 * recently applied custom-style state. This is internal plugin machinery, not
 * a public mutation API.
 *
 * @param state The custom-style plugin state to mirror.
 */
export function syncCustomStyleRenderState(
  state: CustomStylePluginState
): void {
  renderState.customStyles = [...state.styles];
  renderState.hideNumbering = state.hideNumbering;
  rebuildStyleByNameMap(renderState.customStyles);
  invalidateStyleCache();
}


function isPluginStateSource(
  source: NonNullable<CustomStyleSource>
): source is CustomStylePluginState {
  const candidate = source as Partial<CustomStylePluginState>;
  return (
    !Array.isArray(source) &&
    Array.isArray(candidate.styles) &&
    typeof candidate.hideNumbering === 'boolean'
  );
}

function stylesFromSource(source?: CustomStyleSource): readonly Style[] {
  if (Array.isArray(source)) {
    const styles = source as readonly Style[];
    return styles;
  }
  if (source) {
    if (isPluginStateSource(source)) {
      return source.styles;
    }
    return getCustomStylesFromState(source as EditorState);
  }
  return renderState.customStyles;
}

// None & None-@#$- have same effect of None.
// None-@#$-<styleLevel> is used for numbering to set style level for None, based on the cursor level style level.
function isValidStyleName(
  styleName: string | undefined,
  styles: readonly Style[]
): boolean {
  return (
    !!styleName &&
    !styleName.includes(RESERVED_STYLE_NONE_NUMBERING) &&
    styles.length > 0
  );
}

/**
 * Returns `true` when `styleName` denotes the default "no custom style"
 * value — the reserved {@link RESERVED_STYLE_NONE} name, a missing/empty
 * name, or the legacy `'default'` alias used by table-style pickers.
 */
export function isDefaultStyleName(styleName?: string): boolean {
  if (!styleName) {
    return true;
  }

  const normalized = styleName.trim().toLowerCase();
  return (
    normalized === RESERVED_STYLE_NONE.toLowerCase() ||
    normalized === 'default'
  );
}

/**
 * Returns the reserved style name that represents "no custom style applied".
 * Callers should use this instead of referencing the literal name so that the
 * custom-styles plugin remains the single owner of the value.
 */
export function getDefaultStyleName(): string {
  return RESERVED_STYLE_NONE;
}

/**
 * Return a copy of `styles` with `style` inserted or replaced by name. This
 * helper is pure; applying the result to the editor requires a custom-styles
 * command transaction.
 *
 * @param styles The current style list.
 * @param style The style to insert or replace.
 * @returns The next style list.
 */
export function upsertCustomStyle(
  styles: readonly Style[],
  style: Style | undefined | null
): Style[] {
  const next = [...styles];
  if (!style?.styleName) {
    return next;
  }
  const normalizedName = normalizeStyleName(style.styleName);
  const index = next.findIndex(
    (item) =>
      item?.styleName && normalizeStyleName(item.styleName) === normalizedName
  );
  if (index === -1) {
    next.push(style);
  } else {
    next[index] = style;
  }
  return next;
}

/**
 * Back-compatible name for the pure upsert helper. The first argument is the
 * style to upsert; the optional source supplies the base list. Unlike the
 * legacy implementation, this does not mutate global state.
 *
 * @param style The style to insert or replace.
 * @param source Editor state or a style list to use as the base.
 * @returns The next style list.
 */
export function addStyleToList(
  style: Style | undefined | null,
  source?: CustomStyleSource
): Style[] {
  return upsertCustomStyle(stylesFromSource(source), style);
}

/**
 * Remove a style by name from a style list.
 *
 * @param styles The current style list.
 * @param styleName The style name to remove.
 * @returns The next style list.
 */
export function removeCustomStyleFromList(
  styles: readonly Style[],
  styleName: string
): Style[] {
  const normalizedName = normalizeStyleName(styleName);
  return styles.filter(
    (style) =>
      style?.styleName && normalizeStyleName(style.styleName) !== normalizedName
  );
}

/**
 * Rename a style in a style list.
 *
 * @param styles The current style list.
 * @param oldStyleName The existing style name.
 * @param newStyleName The replacement style name.
 * @returns The next style list.
 */
export function renameCustomStyleInList(
  styles: readonly Style[],
  oldStyleName: string,
  newStyleName: string
): Style[] {
  const normalizedOldName = normalizeStyleName(oldStyleName);
  return styles.map((style) =>
    style?.styleName && normalizeStyleName(style.styleName) === normalizedOldName
      ? { ...style, styleName: newStyleName }
      : style
  );
}

// check if the entered style name already exist
export function isCustomStyleExists(
  styleName: string,
  source?: CustomStyleSource
): boolean {
  const styles = stylesFromSource(source);
  if (!isValidStyleName(styleName, styles)) {
    return false;
  }
  const normalizedName = normalizeStyleName(styleName);
  return styles.some(
    (style) =>
      style?.styleName && normalizeStyleName(style.styleName) === normalizedName
  );
}

// get a style by styleName
export function getCustomStyleByName(
  name: string,
  source?: CustomStyleSource
): Style {
  const styles = stylesFromSource(source);
  if (isValidStyleName(name, styles)) {
    if (source === undefined) {
      const cached = styleByNameMap.get(normalizeStyleName(name));
      if (cached) {
        return cached;
      }
    }
    const normalizedName = normalizeStyleName(name);
    const configured = styles.find(
      (style) =>
        style?.styleName && normalizeStyleName(style.styleName) === normalizedName
    );
    if (configured) {
      return configured;
    }
    // Imported docs may carry style names that do not exist in the configured
    // style list (e.g. class-derived names like CellHeading). Do not coerce
    // those unknown names to Normal, or we inject Normal spacing unexpectedly.
    return isDefaultStyleName(name)
      ? DEFAULT_STYLE
      : { styleName: name, styles: {} };
  }
  return DEFAULT_STYLE;
}

/**
 * Render-cache fallback for code paths that cannot access editor state (notably
 * schema serialization). Prefer {@link getCustomStylesFromState} whenever an
 * editor state is available.
 *
 * @returns The last synchronized render style list.
 */
export function getCachedStyles(): Style[] {
  return [...renderState.customStyles];
}

export function getHidenumberingFlag(): boolean {
  return renderState.hideNumbering;
}

// get a style by Level
export function getCustomStyleByLevel(
  level: number,
  source?: CustomStyleSource
): Style | null {
  const styles = stylesFromSource(source);
  if (styles.length > 0) {
    for (const obj of styles) {
      if (
        obj.styles?.hasNumbering &&
        obj.styles.styleLevel &&
        level === Number(obj.styles.styleLevel)
      ) {
        return obj;
      }
    }
  }
  return null;
}

// To find the custom style exists with the given level.
export function isPreviousLevelExists(
  previousLevel: number,
  source?: CustomStyleSource
): boolean {
  let isLevelExists = true;
  const styles = stylesFromSource(source);
  if (styles.length > 0 && 0 < previousLevel) {
    const value = styles.find((style) => {
      let retVal = false;
      if (style?.styles) {
        retVal = Number(style.styles.styleLevel) === previousLevel;
      }
      return retVal;
    });
    isLevelExists = !!value;
  }
  return isLevelExists;
}

// [FS] IRAD-1046 2020-09-24
// To create a style object from the customstyles to show the styles in the example piece.
export function getCustomStyle(customStyle): CSSStyle {
  const style: CSSStyle = {};

  for (const property in customStyle) {
    applyCustomStyleProperty(style, customStyle, property);
  }
  return style;
}

function applyCustomStyleProperty(
  style: CSSStyle,
  customStyle,
  property: string
): void {
  const styleWithMargins = style as CSSStyle & {
    marginTop?: string;
    marginBottom?: string;
    marginLeft?: string;
    marginRight?: string;
  };

  switch (property) {
    case 'strong':
      applyStrongStyle(style, customStyle);
      break;
    case 'em':
      applyConditionalStyle(style, customStyle[property], 'fontStyle', 'italic');
      break;
    case 'color':
      style.color = customStyle[property];
      break;
    case 'textHighlight':
      style.backgroundColor = customStyle[property];
      break;
    case 'fontSize':
      style.fontSize = customStyle[property];
      break;
    case 'fontName':
      style.fontName = customStyle[property];
      break;
    case 'strike':
      applyConditionalStyle(
        style,
        customStyle[property],
        'textDecorationLine',
        'line-through'
      );
      break;
    case 'super':
      style.verticalAlign = 'super';
      break;
    case 'underline':
      applyConditionalStyle(
        style,
        customStyle[property],
        'textDecoration',
        'underline'
      );
      break;
    case 'textAlign':
      style.textAlign = customStyle[property];
      break;
    case 'lineHeight':
      style.lineHeight = customStyle[property];
      break;
    case 'marginTop':
    case 'marginBottom':
    case 'marginLeft':
    case 'marginRight':
      styleWithMargins[property] = customStyle[property];
      break;
    default:
      break;
  }
}

function applyStrongStyle(style: CSSStyle, customStyle): void {
  if (!customStyle.boldPartial && customStyle.strong) {
    style.fontWeight = 'bold';
  }
}

function applyConditionalStyle(
  style: CSSStyle,
  enabled: unknown,
  property: string,
  value: string
): void {
  if (enabled) {
    (style as Record<string, string>)[property] = value;
  }
}
