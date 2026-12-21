/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Extension, Editor , getSchema } from '@tiptap/core';
import type { EditorEvents, JSONContent } from '@tiptap/core';
import { StarterKit } from '@tiptap/starter-kit';
import { licitDefaultPlugins } from './defaultEditorPlugins';
import { TextSelection } from '@tiptap/pm/state';
import { partitionPlugins } from './convertFromJSON';
import type { PluginEntry } from './convertFromJSON';
import { UICommand } from '../core';
import type { Schema, NodeSpec, Node } from '@tiptap/pm/model';
import { Schema as PMSchema } from '@tiptap/pm/model';
import { createEditorFlagsPlugin, createRuntimePlugin } from '../commands/runtimePlugin';
import { noop, DOC } from '../commands';
import { LICIT_MARK_EXTENSIONS } from './editorMarks';
import { LICIT_NODE_EXTENSIONS } from './editorNodes';
import OrderedMap from 'orderedmap';
import { Indent } from './extensions/indent';
import type { EditorRuntime } from './types';
import type { EditorViewEx } from './constants';
import { TableRowEx } from './extensions/tableRowEx';
import { TableCellEx } from './extensions/tableCellEx';
import { TableEx } from './extensions/tableEx';
import { TableHeaderEx } from './extensions/tableHeaderEx';
import ParagraphNodeSpec from './specs/paragraphNodeSpec';
import { DOC_NODE_ATTRIBUTES } from './specs/docNodeSpec';
import type { EditorView } from '@tiptap/pm/view';
import DocLayoutCommand from './commands/docLayoutCommand';
import { repairDoc } from '../utils/utils/licit-repair';
import type { LicitDocument } from '../utils/models/licit-document';
import cx from 'classnames';
import { el } from '../commands/ui/dom';
import { preLoadFonts } from './specs/fontTypeMarkSpec';

/**
 * LICIT properties:
 *  width {string} [100%] Width of the editor.
 *  height {string} [100%] Height of the editor.
 *  readOnly {boolean} [false] To enable/disable editing mode.
 *  onChange {@callback} [null] Fires after each significant change.
 *  @param data {JSON} Modified document data.
 *  onReady {@callback} [null] Fires when the editor is fully ready.
 *  @param ref {LICIT} Rerefence of the editor.
 *  data {JSON} [null] Document data to be loaded into the editor.
 *  disabled {boolean} [false] Disable the editor.
 *  embedded {boolean} [false] Disable/Enable inline behaviour.
 *  plugins [plugins] External ProseMirror Plugins into the editor.
 *  theme {string} [light] light/dark theme support for toolbar.
 */

export type ChangeCB = (
  data: JSONContent,
  isEmpty: boolean,
  view: EditorView
) => void;

export type ReadyCB = (ref: LicitHandle) => void;
export interface LicitProps {
  width?: string;
  height?: string;
  readOnly?: boolean;
  data?: JSONContent;
  /** Enables editor debugging features (reserved; forwarded by ngx-licit). */
  debug?: boolean;
  disabled?: boolean;
  /** Collaborative document id (reserved; forwarded by ngx-licit). */
  docID?: string;
  embedded?: boolean;
  plugins?: PluginEntry[];
  runtime?: EditorRuntime;
  onChange?: ChangeCB;
  onReady?: ReadyCB;
  theme?: string;
  /**
   * When true, invalid `data` (JSON the schema cannot parse) is a hard
   * failure — the editor throws instead of silently starting with an
   * empty document. Used by headless normalization, where a blank result
   * would otherwise hide a broken document.
   */
  strictContent?: boolean;
}

export interface LicitHandle {
  editor: Editor;
  editorView: EditorView | null;
  goToEnd: () => void;
  pageLayout: () => void;
  setContent: (content: JSONContent) => void;
  getContent: () => JSONContent;
  insertJSON: (json: JSONContent) => void;
  isNodeHasAttribute: (node: Node, attrName: string) => boolean;
}

let effectiveSchema: Schema | null = null;
let editorSchema: Schema | null = null;
let licitPlugins: Extension | null = null;

const prepareEffectiveSchema = (
  defaultExtensions: Extension[]
): {
  editorSchema: Schema;
  licitPlugins: Extension;
} | null => {
  // Return early if already initialized
  if (effectiveSchema) {
    return null;
  }

  try {
    // Get base schema
    const baseSchema = getSchema(defaultExtensions);

    // Helper to safely update node attributes
    const updateNodeAttrs = (nodeName: string, licitNode: NodeSpec): void => {
      const nodesMap = baseSchema.spec.nodes;
      const tiptapNode = nodesMap.get(nodeName);

      if (!tiptapNode || !licitNode.attrs) {
        return;
      }

      // Create new attrs object instead of mutating
      const mergedAttrs = {
        ...tiptapNode.attrs,
        ...Object.fromEntries(
          Object.entries(licitNode.attrs).filter(
            ([key]) => !tiptapNode.attrs?.[key]
          )
        ),
      };

      // Safe mutation if we own this object
      Object.assign(tiptapNode, { attrs: mergedAttrs });
    };

    // Update paragraph node
    updateNodeAttrs(DOC, { attrs: DOC_NODE_ATTRIBUTES });

    // The licit node/mark extensions are registered natively through
    // `defaultExtensions` (see below), so the base schema already carries
    // every licit spec — no OrderedMap surgery is needed anymore.
    const defaultEditorSchema = new PMSchema({
      nodes: baseSchema.spec.nodes,
      marks: baseSchema.spec.marks,
    });
    const finalSchema = defaultEditorSchema;

    // External `plugins` are mount-scoped — they are registered per editor
    // in createLicitEditor, not cached here.
    const pluginsExtension = licitDefaultPlugins;

    // Update module-level variables (consider refactoring this pattern)
    effectiveSchema = finalSchema;
    editorSchema = finalSchema;
    licitPlugins = pluginsExtension;

    return {
      editorSchema: finalSchema,
      licitPlugins: pluginsExtension,
    };
  } catch (error) {
    console.error('Failed to prepare effective schema:', error);
    throw new Error('Schema initialization failed');
  }
};

const updateSpec = (
  schema: Schema,
  attrName: 'marks' | 'nodes',
  existingSchema: Schema
): void => {
  if (!editorSchema) return;

  const keys = Object.keys(schema[attrName]);
  const keysUpdate: string[] = [];

  // Check which keys need to be added
  for (const key of keys) {
    if (!editorSchema[attrName][key]) {
      keysUpdate.push(key);
    }
  };

  // Convert OrderedMap to array [name, spec, name, spec, ...]
  const specMap = schema.spec[attrName] as OrderedMap<unknown>;
  const collection: unknown[] = [];
  //forEach is the standard approach for OrderedMap
  specMap.forEach((name, spec) => { //NOSONAR
    collection.push(name, spec);
  });

  // update current array with the latest info
  for (let i = 0; i < collection.length; i += 2) {
    if (keysUpdate.includes(collection[i] as string)) {
      existingSchema.spec[attrName] = (
        existingSchema.spec[attrName] as OrderedMap<unknown>
      ).update(collection[i] as string, collection[i + 1]);
    } else {
      updateSpecAttrs(i, collection, existingSchema, attrName);
    }
  }

  // Recreate the schema to include new marks/nodes
  if (keysUpdate.length > 0) {
    editorSchema = new PMSchema({
      nodes: existingSchema.spec.nodes,
      marks: existingSchema.spec.marks,
    });
  }
};

export const updateSpecAttrs = (
  i: number,
  collection: Array<unknown>,
  existingSchema: Schema,
  attrName: 'marks' | 'nodes'
): void => {
  const attrsTipTap = (collection[i + 1] as { attrs?: Record<string, unknown> })
    ?.attrs;
  if (attrsTipTap) {
    const specMap = existingSchema.spec[attrName] as OrderedMap<unknown>;

    // Find the matching spec in the existing schema
    //forEach is the standard approach for OrderedMap
    specMap?.forEach((name, spec) => { //NOSONAR
      if (name === collection[i]) {
        const attrsLicit = (spec as { attrs?: Record<string, unknown> })?.attrs;
        if (attrsLicit) {
          const attrKeys = Object.keys(attrsTipTap);
          for (const key of attrKeys) {
            if (!attrsLicit[key]) {
              attrsLicit[key] = attrsTipTap[key];
            }
          };
        }
      }
    });
  }
};

const onBeforeCreate = (params: {
  props: EditorEvents['beforeCreate'];
  schema: Schema | null;
}): void => {
  const editor = params.props.editor;
  UICommand.prototype.editor = editor;

  if (!editorSchema) {
    // prepareEffectiveSchema has not run (or failed) — there is no
    // effective schema to merge, so keep TipTap's schema as-is.
    params.schema = editor.schema;
    return;
  }

  // Always merge the effective (licit) schema into the editor schema —
  // including when `effectiveSchema` is already populated; otherwise
  // subsequent mounts would keep the bare TipTap schema and lose licit
  // node/mark specs (landscape_section, bookmark, paragraph attrs, ...).
  updateSpec(editor.schema, 'marks', editorSchema);
  updateSpec(editor.schema, 'nodes', editorSchema);

  editor.schema = new PMSchema({
    nodes: editorSchema.spec.nodes,
    marks: editorSchema.spec.marks,
  });
  params.schema = editor.schema;
};

const onCreate = (
  _editor: Editor,
  _editorView: EditorView,
  onReady?: ReadyCB,
  handle?: LicitHandle
): void => {
  // The editor is ready.
  if (onReady && handle) {
    onReady(handle);
  }
};

/**
 * Stamps `objectMetaData.lastEditedOn` on the serialized document JSON,
 * matching the legacy `Licit._onChange` contract.
 */
const stampLastEditedOn = (docJson: JSONContent): void => {
  if (!docJson || typeof docJson !== 'object') {
    return;
  }

  const attrs = (docJson.attrs ??= {}) as Record<string, unknown>;
  const existing = attrs.objectMetaData as
    | Record<string, unknown>
    | undefined;
  // Only refuse to stamp when an existing objectMetaData is frozen —
  // `Object.isFrozen(undefined)` is true for primitives and would
  // otherwise silently skip stamping on fresh documents.
  if (existing !== undefined && Object.isFrozen(existing)) {
    return;
  }

  attrs.objectMetaData = {
    ...existing,
    lastEditedOn: new Date().toISOString().replace('Z', '+00:00'),
  };
};

const onUpdate = (editor: Editor, onChange?: ChangeCB): void => {
  // The content has changed.
  if (onChange) {
    const docJson = editor.getJSON();
    stampLastEditedOn(docJson);
    onChange(docJson, editor.isEmpty, editor.view);
  }
};

/**
 * A live, mounted LICIT editor instance — the headless equivalent of the
 * removed React `<Licit>` component.
 */
export interface LicitSession {
  /** The ProseMirror/Tiptap editor. */
  editor: Editor;
  /** Imperative handle matching the legacy `LicitHandle` contract. */
  handle: LicitHandle;
  /** Updates mount-time props that may change after creation. */
  update: (props: Partial<LicitProps>) => void;
  /** Destroys the editor and detaches all DOM. */
  destroy: () => void;
}

/**
 * Minimal layout container preserving the classes existing CSS and host
 * integrations rely on — `ltt-editor` (the CSS scope root for all licit
 * stylesheets), `prosemirror-editor-wrapper.{theme}`, `ltt-editor-frameset`,
 * `ltt-editor-frame-body`, and the `.ltt-frag` editor mount — without any
 * toolbar/head/footer chrome. The editor is headless: every UI surface is
 * provided by the host through `EditorRuntime.ui`.
 */
function createEditorContainer(opts: {
  embedded?: boolean;
  height?: string | number;
  readOnly?: boolean;
  theme?: string;
  width?: string | number;
}): { el: HTMLElement; editorMount: HTMLElement } {
  const { embedded, height, readOnly, theme, width } = opts;

  const mainStyle: Partial<CSSStyleDeclaration> = {};
  if (width && width !== 'auto') {
    mainStyle.width = isNaN(width as number) ? `${width}` : `${width}vh`;
  }
  if (height && height !== 'auto') {
    mainStyle.height = isNaN(height as number) ? `${height}` : `${height}vh`;
  }

  const editorMount = el('div', { class: 'ltt-frag' });
  const el_ = el(
    'div',
    {
      class: cx('ltt-editor', 'prosemirror-editor-wrapper', theme ?? 'dark', {
        embedded,
        readOnly,
      }),
    },
    el(
      'div',
      {
        class: cx('ltt-editor-frameset', {
          'with-fixed-layout': mainStyle.width || mainStyle.height,
          embedded,
        }),
        style: mainStyle,
      },
      el(
        'div',
        { class: 'ltt-editor-frame-main' },
        el(
          'div',
          { class: 'ltt-editor-frame-body' },
          el('div', { class: 'ltt-editor-frame-body-scroll' }, editorMount)
        )
      )
    )
  );
  return { el: el_, editorMount };
}

/**
 * Mounts a headless LICIT editor into `host`.
 *
 * Assembles the extension list, runs the schema merge in `onBeforeCreate`,
 * stamps `lastEditedOn` on change, and mounts the editing surface only —
 * no toolbar or chrome. All UI is supplied by the host via
 * `EditorRuntime.ui` ({@link EditorUiHost}).
 *
 * @param host - The element the editor container is appended to.
 * @param props - Editor props (same shape as the legacy `LicitProps`).
 * @returns The mounted session.
 */
export function createLicitEditor(
  host: HTMLElement,
  props: LicitProps
): LicitSession {
  preLoadFonts();

  const {
    plugins,
    width,
    height,
    runtime,
    data,
    readOnly,
    embedded,
    disabled,
    onChange,
    onReady,
    theme,
    strictContent,
  } = props;

  const finalOnChange = onChange || noop;
  const finalOnReady = onReady || noop;
  let finalReadOnly = readOnly || false;
  // Repair incoming document JSON (cheap renames/sanity fixes) before the
  // schema parses the content.
  const finalData = data ? repairDoc(data as LicitDocument) : null;
  const finalDisabled = disabled || false;
  const finalEmbedded = embedded || false;
  // Handle Image Upload from Angular App
  const finalRuntime = runtime || null;
  const finalPlugins = plugins || null;
  // Split the `plugins` prop: Tiptap extensions join the extension list;
  // raw PM plugins are registered per mount via `addProseMirrorPlugins`.
  const { extensions: pluginExtensions, legacy: legacyPlugins } =
    partitionPlugins(finalPlugins);

  // Theme class on the editor wrapper. By default uses dark theme.
  const finalTheme = theme || 'dark';

  const defaultExtensions = [
    StarterKit.configure({
      codeBlock: false,
      bold: false,
      italic: false,
      paragraph: false,
      bulletList: false,
      orderedList: false,
      listItem: false,
      // Licit provides its own `link`/`code` mark specs; disabling the
      // StarterKit versions keeps the schema's mark order identical to
      // the legacy OrderedMap `addToEnd` registration.
      code: false,
      link: false,
    }),
    ParagraphNodeSpec,
    Indent,
    TableEx.configure({
      resizable: true,
    }),
    TableRowEx,
    TableHeaderEx,
    TableCellEx,
    // Node extensions append to the end of the schema's node map,
    // matching the legacy `updateEditorNodes` addToEnd order.
    ...LICIT_NODE_EXTENSIONS,
    // Mark extensions append to the end of the schema's mark map,
    // matching the legacy `updateEditorMarks` addToEnd order.
    ...LICIT_MARK_EXTENSIONS,
  ] as Extension[];

  if (!effectiveSchema) {
    prepareEffectiveSchema(defaultExtensions);
  }

  const chrome = createEditorContainer({
    embedded: finalEmbedded,
    height,
    readOnly: finalReadOnly,
    theme: finalTheme,
    width,
  });
  host.appendChild(chrome.el);

  const editor = new Editor({
    element: chrome.editorMount,
    extensions: [
      ...defaultExtensions,
      ...(licitPlugins ? [licitPlugins] : []),
      ...pluginExtensions,
      // External PM plugins are mount-scoped (each Licit instance may pass
      // a different set) — registering them here also wires nodeViews,
      // plugin state, etc.
      Extension.create({
        name: 'licitExternalPlugins',
        addProseMirrorPlugins() {
          return legacyPlugins;
        },
      }),
      Extension.create({
        name: 'licitRuntimeAndFlags',
        addProseMirrorPlugins() {
          return [
            createRuntimePlugin(finalRuntime),
            // The view's `runtime`/`readOnly`/`disabled` fields are only
            // assigned after the view exists — too late for nodeViews
            // mounting during construction. The flags plugin state lets
            // them read the same values from `view.state` immediately.
            createEditorFlagsPlugin({
              readOnly: finalReadOnly,
              disabled: finalDisabled,
            }),
          ];
        },
      }),
    ],
    onBeforeCreate(beforeProps: EditorEvents['beforeCreate']): void {
      // Before the view is created.
      onBeforeCreate({ props: beforeProps, schema: effectiveSchema });
    },
    content: finalData,
    editable: !finalReadOnly,
    enableContentCheck: strictContent ?? false,
  });

  const eView: EditorViewEx = editor.view;
  eView.readOnly = finalReadOnly;
  eView.disabled = finalDisabled;
  eView.runtime = finalRuntime ?? undefined;

  // Public methods
  const goToEnd = (): void => {
    const view = editor.view;
    const tr = view.state.tr;
    view.dispatch(
      tr.setSelection(TextSelection.atEnd(view.state.doc)).scrollIntoView()
    );
    view.focus();
  };

  const pageLayout = (): void => {
    const DOC_LAYOUT = new DocLayoutCommand();
    DOC_LAYOUT.waitForUserInput(
      editor.view.state,
      editor.view.dispatch,
      editor.view
    )
      .then((inputs) => {
        DOC_LAYOUT.executeWithUserInput(
          editor.view.state,
          editor.view.dispatch,
          editor.view,
          inputs
        );
      })
      .catch((error: unknown) => {
        console.error('Page layout error:', error);
      });
  };

  const setContent = (content: JSONContent): void => {
    editor.commands.setContent(content);
  };

  const getContent = (): JSONContent => {
    return editor.getJSON();
  };

  const insertJSON = (json: JSONContent): void => {
    editor.commands.insertContent(json);
  };

  const isNodeHasAttribute = (node: Node, attrName: string): boolean => {
    const value = node.attrs?.[attrName];
    return typeof value === 'boolean' ? value : undefined;
  };

  const handle: LicitHandle = {
    editor,
    editorView: editor.view,
    goToEnd,
    pageLayout,
    setContent,
    getContent,
    insertJSON,
    isNodeHasAttribute,
  };

  const handleCreate = (createProps: EditorEvents['create']): void => {
    onCreate(
      createProps.editor,
      createProps.editor.view,
      finalOnReady,
      handle
    );
  };

  const handleUpdate = (updateProps: EditorEvents['update']): void => {
    onUpdate(updateProps.editor, finalOnChange);
  };

  editor.on('create', handleCreate);
  editor.on('update', handleUpdate);

  const update = (next: Partial<LicitProps>): void => {
    if (next.readOnly !== undefined) {
      finalReadOnly = next.readOnly;
      editor.setEditable(!next.readOnly);
      eView.readOnly = next.readOnly;
      chrome.el.classList.toggle('readOnly', next.readOnly === true);
    }
    if (next.disabled !== undefined) {
      eView.disabled = next.disabled;
    }
    if (next.runtime !== undefined) {
      eView.runtime = next.runtime;
    }
  };

  const destroy = (): void => {
    editor.off('create', handleCreate);
    editor.off('update', handleUpdate);
    editor.destroy();
    chrome.el.remove();
  };

  return { editor, handle, update, destroy };
}
