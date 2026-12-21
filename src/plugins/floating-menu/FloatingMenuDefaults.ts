/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 * @file Default floating-menu wiring.
 *
 * This module — not the {@link FloatingMenuPlugin} — owns the concrete
 * knowledge of what the default menu items do (copy/paste, citations,
 * info icons, slices, references). It produces a generic
 * {@link FloatingMenuItemProvider}, a paste-as-reference keymap and a
 * slice loader that consumers can hand to the generic plugins.
 */

import { Fragment, Node, Slice } from '@tiptap/pm/model';
import { EditorState, Plugin, Transaction } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
import { insertReference } from '../referencing';
import { createSliceManager } from './slice';
import {
  FloatRuntime,
  FloatingMenuContext,
  FloatingMenuItem,
  FloatingMenuItemProvider,
  SliceModel,
} from './model';
import { setForceRescanMeta } from './FloatingMenuDecorationsPlugin';
import { createKeyMapPlugin, makeKeyMapWithCommon } from '../../core';
import { canNodeTypeReplaceBlockAt } from '../../utils/utils/canNodeTypeReplaceBlock';

export const KEY_PASTE_REF = makeKeyMapWithCommon('FloatingMenuPlugin', 'Mod-Alt-v');

export interface UrlConfig {
  instanceUrl?: string;
  referenceUrl?: string;
}

/** Dependencies the default item set needs (host-provided). */
export interface FloatingMenuDefaultsDeps {
  sliceRuntime: FloatRuntime;
  urlConfig?: UrlConfig;
}

/** What {@link createFloatingMenuDefaults} produces. */
export interface FloatingMenuDefaultsWiring {
  /** Item provider to hand to {@link FloatingMenuPlugin}. */
  items: FloatingMenuItemProvider;
  /** `Mod-Alt-v` paste-as-reference keymap plugins. */
  keymap: Plugin[];
  /**
   * Loads the document's slices and stamps their `isDeco` attrs — wire
   * to the decorations plugin's `onViewInit`.
   */
  loadSlices: (view: EditorView) => Promise<void>;
}

/** Handlers the default item set delegates to — see {@link createMenuCallbacks}. */
export interface DefaultMenuHandlers {
  enableCopy: (ctx?: FloatingMenuContext) => boolean;
  enablePaste: (ctx?: FloatingMenuContext) => boolean;
  enablePasteAsReference: (ctx?: FloatingMenuContext) => boolean;
  enableCitationAndComment: (ctx?: FloatingMenuContext) => boolean;
  enableTagAndInfoicon: (ctx?: FloatingMenuContext) => boolean;
  copyRich: (ctx?: FloatingMenuContext) => unknown;
  paste: (ctx?: FloatingMenuContext) => unknown;
  pasteAsReference: (ctx?: FloatingMenuContext) => unknown;
  createCitation: (ctx?: FloatingMenuContext) => unknown;
  createInfoIcon: (ctx?: FloatingMenuContext) => unknown;
  createSlice: (ctx?: FloatingMenuContext) => unknown;
  showReferences: (ctx?: FloatingMenuContext) => unknown;
  addComment: (ctx?: FloatingMenuContext) => unknown;
  addTag: (ctx?: FloatingMenuContext) => unknown;
}

type SliceManager = ReturnType<typeof createSliceManager>;

export function getDefaultMenuItems(
  handlers: DefaultMenuHandlers
): FloatingMenuItem[] {
  return [
    {
      id: 'comment',
      label: 'Add Comment',
      showInReadOnly: true,
      isEnabled: handlers.enableCitationAndComment,
      onClick: handlers.addComment,
    },
    {
      id: 'tag',
      label: 'Add Tag',
      showInReadOnly: true,
      isEnabled: handlers.enableCitationAndComment,
      onClick: handlers.addTag,
    },
    {
      id: 'citation',
      label: 'Create Citation',
      isEnabled: handlers.enableCitationAndComment,
      onClick: handlers.createCitation,
    },
    {
      id: 'info',
      label: 'Create Infoicon',
      isEnabled: handlers.enableTagAndInfoicon,
      onClick: handlers.createInfoIcon,
    },
    {
      id: 'copy',
      label: 'Copy (Ctrl + C)',
      showInReadOnly: true,
      isEnabled: handlers.enableCopy,
      onClick: handlers.copyRich,
    },
    {
      id: 'paste',
      label: 'Paste (Ctrl + V)',
      isEnabled: handlers.enablePaste,
      onClick: handlers.paste,
    },
    {
      id: 'paste-ref',
      label: 'Paste As Reference (Ctrl + Alt + V)',
      isEnabled: handlers.enablePasteAsReference,
      onClick: handlers.pasteAsReference,
    },
    {
      id: 'slice',
      label: 'Create Referent',
      showInReadOnly: true,
      onClick: handlers.createSlice,
    },
    {
      id: 'insert-ref',
      label: 'Insert Reference',
      onClick: handlers.showReferences,
    },
  ];
}

export function createMenuCallbacks(
  view: EditorView,
  deps: { sliceManager: SliceManager; urlConfig?: UrlConfig },
  hasClipboard = true,
  hasPM = true
): DefaultMenuHandlers {
  return {
    enableCopy: () => !view.state.selection.empty,
    enablePaste: () => hasClipboard,
    enablePasteAsReference: () => hasPM,
    enableCitationAndComment: () => !view.state.selection.empty,
    enableTagAndInfoicon: () => true,
    copyRich: (ctx?: FloatingMenuContext) =>
      copySelectionRich(ctx?.view ?? view, ctx),
    paste: (ctx?: FloatingMenuContext) =>
      pasteFromClipboard(ctx?.view ?? view, ctx),
    pasteAsReference: (ctx?: FloatingMenuContext) =>
      void pasteAsReference(ctx?.view ?? view, deps, ctx),
    createCitation: () => createCitationHandler(deps.sliceManager),
    createInfoIcon: () => createInfoIconHandler(deps.sliceManager),
    createSlice: (ctx?: FloatingMenuContext) =>
      createNewSlice(ctx?.view ?? view, deps),
    showReferences: (ctx?: FloatingMenuContext) =>
      showReferences(ctx?.view ?? view, deps),
    addComment: () => { },
    addTag: () => { },
  };
}

export function copySelectionRich(
  view: EditorView,
  ctx?: Pick<FloatingMenuContext, 'close'>
): void {
  const { state } = view;
  if (state.selection.empty) return;

  if (!view.hasFocus()) view.focus();

  const slice = state.selection.content();

  const sliceJSON = {
    content: slice.content.toJSON(),
    openStart: slice.openStart,
    openEnd: slice.openEnd,
    sliceModel: createSliceObject(view, {}),
  };

  navigator.clipboard
    .writeText(JSON.stringify(sliceJSON))
    .then(() => { })
    .catch((err) => console.error('Clipboard write failed', err));
  ctx?.close();
}

export function createSliceObject(editorView: EditorView, urlConfig: UrlConfig): SliceModel {
  const referenceUrl = urlConfig?.referenceUrl;
  const instanceUrl = urlConfig?.instanceUrl;
  const sliceModel: SliceModel = {
    name: '',
    description: '',
    id: '',
    referenceType: '',
    source: '',
    from: '',
    to: '',
    ids: [],
  };

  editorView.focus();

  const $from = editorView.state.selection.$from;
  const $to = editorView.state.selection.$to;

  const from = $from.start($from.depth);
  const to = $to.end($to.depth);

  const paragraphEntries: { pos: number; id?: string; text?: string }[] = [];

  editorView.state.doc.nodesBetween(from, to, (node, pos) => {
    if (node.type.name === 'paragraph') {
      paragraphEntries.push({
        pos,
        id: node.attrs?.objectId,
        text: node.textContent?.trim() || undefined,
      });
    }
  });

  paragraphEntries.sort((a, b) => a.pos - b.pos);
  const objectIds = paragraphEntries
    .filter(entry => entry.id !== undefined)
    .map(entry => entry.id);

  const firstParagraphText = paragraphEntries.find(entry => entry.text)?.text ?? '';

  sliceModel.id = instanceUrl + crypto.randomUUID();
  sliceModel.ids = objectIds;
  sliceModel.from = objectIds.length > 0 ? objectIds[0] : '';
  sliceModel.to = objectIds.length > 0 ? objectIds.at(-1) : '';

  const viewWithDocView = editorView;
  sliceModel.source = viewWithDocView?.['docView']?.node?.attrs?.objectId;
  sliceModel.referenceType = referenceUrl;

  const today = new Date().toISOString().split('T')[0];
  const snippet = (firstParagraphText || 'Untitled').substring(0, 20);
  sliceModel.name = `${snippet} - ${today}`;

  return sliceModel;
}

export async function pasteFromClipboard(
  view: EditorView,
  ctx?: Pick<FloatingMenuContext, 'close'>
): Promise<void> {
  try {
    if (!view.hasFocus()) view.focus();

    const text = await navigator.clipboard.readText();
    let tr: Transaction;

    if (text.trim().startsWith('{') || text.trim().startsWith('[')) {
      const parsed = JSON.parse(text);
      const slice = Slice.fromJSON(view.state.schema, parsed);
      // A pasted slice can contain top-level blocks that the block
      // containing the selection does not accept (e.g. a table inside
      // enhanced_table_figure_notes). ProseMirror's default insertion
      // moves such blocks outside the restrictive parent and splits the
      // surrounding structure; flatten them to paragraphs instead.
      tr = view.state.tr.replaceSelection(
        sanitizeSliceForPosition(view.state, slice)
      );
    } else {
      tr = view.state.tr.insertText(
        text,
        view.state.selection.from,
        view.state.selection.to
      );
    }
    view.dispatch(tr.scrollIntoView());
  } catch (err) {
    console.error('Clipboard paste failed:', err);
  } finally {
    ctx?.close();
  }
}

export function sanitizeSliceForPosition(
  state: EditorState,
  slice: Slice
): Slice {
  const { doc, schema, selection } = state;
  const paragraphType = schema.nodes['paragraph'];
  if (!paragraphType) {
    return slice;
  }

  const isAllowed = (node: Node) =>
    !node.isBlock ||
    canNodeTypeReplaceBlockAt(doc, selection.from, node.type);

  let hasDisallowedBlock = false;
  slice.content.forEach((node) => {
    if (!isAllowed(node)) {
      hasDisallowedBlock = true;
    }
  });
  if (!hasDisallowedBlock) {
    return slice;
  }

  const children: Node[] = [];
  slice.content.forEach((node) => {
    if (isAllowed(node)) {
      children.push(node);
      return;
    }
    const text = node.textContent.trim();
    children.push(
      text
        ? paragraphType.create({}, schema.text(text))
        : paragraphType.create()
    );
  });

  return Slice.maxOpen(Fragment.from(children));
}

export async function pasteAsReference(
  view: EditorView,
  deps: { sliceManager: SliceManager; urlConfig?: UrlConfig },
  ctx?: Pick<FloatingMenuContext, 'close'>
): Promise<void> {
  try {
    if (!view.hasFocus()) view.focus();
    const text = await navigator.clipboard.readText();
    const parsed = JSON.parse(text);
    const sliceModel: SliceModel = parsed.sliceModel;

    if (!deps.sliceManager?.createSliceViaDialog) {
      throw new Error(
        'SliceManager or createSliceViaDialog is not initialized'
      );
    }

    const val = await deps.sliceManager.createSliceViaDialog(sliceModel);
    if (!val) {
      return;
    }
    insertReference(
      view,
      val.id,
      val.source,
      view['docView']?.node?.attrs?.objectMetaData?.name,
      val.from
    );
  } catch (err) {
    console.error('Failed to paste content or create slice:', err);
  } finally {
    ctx?.close();
  }
}

export async function clipboardHasData(): Promise<boolean> {
  try {
    const text = await navigator.clipboard.readText();
    return !!text;
  } catch {
    return false;
  }
}

export async function clipboardHasProseMirrorData(): Promise<boolean> {
  try {
    const text = await navigator.clipboard.readText();
    if (!text) return false;
    const parsed = JSON.parse(text);
    return !!(
      parsed &&
      typeof parsed === 'object' &&
      parsed.content &&
      (Array.isArray(parsed.content) || parsed.content.type)
    );
  } catch {
    return false;
  }
}

export function changeAttribute(_view: EditorView): void {
  const from = _view.state.selection.$from.before(1);
  const node = _view.state.doc.nodeAt(from);
  if (!node) return; // early return if node does not exist
  let tr = _view.state.tr;
  const newattrs = { ...node.attrs };
  const isDeco = { ...newattrs.isDeco };
  isDeco.isSlice = true;
  newattrs.isDeco = isDeco;
  tr = tr.setNodeMarkup(from, undefined, newattrs);
  tr = setForceRescanMeta(tr);
  _view.dispatch(tr);
}

export function createNewSlice(
  view: EditorView,
  deps: { sliceManager: SliceManager; urlConfig?: UrlConfig }
): void {
  const sliceModel = createSliceObject(view, deps.urlConfig ?? {});

  deps.sliceManager
    .createSliceViaDialog(sliceModel)
    .then((val) => {
      deps.sliceManager.addSliceToList(val);
      changeAttribute(view);
    })
    .catch((err) => {
      console.error('createSlice failed with:', err);
    });
}

export function showReferences(
  view: EditorView,
  deps: { sliceManager: SliceManager }
): Promise<void> {
  return deps.sliceManager
    .insertReference()
    .then((val) => {
      insertReference(
        view,
        val.id,
        val.source,
        view['docView']?.node?.attrs?.objectMetaData?.name,
        val.from
      );
    })
    .catch((err) => {
      console.error('createSlice failed with:', err);
    });
}

export function createInfoIconHandler(sliceManager: SliceManager): void {
  sliceManager?.addInfoIcon();
}

export function createCitationHandler(sliceManager: SliceManager): void {
  sliceManager?.addCitation();
}

/**
 * Builds the default floating-menu wiring: an item provider for the
 * generic menu plugin, the paste-as-reference keymap, and the slice
 * loader for the decorations plugin's `onViewInit`.
 */
export function createFloatingMenuDefaults(
  deps: FloatingMenuDefaultsDeps
): FloatingMenuDefaultsWiring {
  const sliceManager = createSliceManager(deps.sliceRuntime);
  const actionDeps = { sliceManager, urlConfig: deps.urlConfig };

  const items: FloatingMenuItemProvider = async (view) => {
    const [hasPM, hasClipboard] = await Promise.all([
      clipboardHasProseMirrorData(),
      clipboardHasData(),
    ]);
    return getDefaultMenuItems(
      createMenuCallbacks(view, actionDeps, hasClipboard, hasPM)
    );
  };

  const keymap = createKeyMapPlugin(
    [
      {
        map: {
          [KEY_PASTE_REF.common]: (_state, _dispatch, view) => {
            void pasteAsReference(view, actionDeps);
            return true;
          },
        },
        name: 'PasteReferencePluginKeyCommands',
      },
    ],
    'FloatingMenu Items'
  ) as Plugin[];

  const loadSlices = async (view: EditorView): Promise<void> => {
    try {
      const result = await sliceManager.getDocumentSlices(view);
      sliceManager.setSlices(result, view.state);
      sliceManager.setSliceAttrs(view);
    } catch (err) {
      console.error('Failed to load slices:', err);
    }
  };

  return { items, keymap, loadSlices };
}
