/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { EditorState } from '@tiptap/pm/state';
import { Fragment, Node as ProseMirrorNode, Slice } from '@tiptap/pm/model';
import { EditorView } from '@tiptap/pm/view';
import {
  EnhancedTableCommands,
  removeEmptyNotesCommand,
} from './EnhancedTableCommands';
import { ImageUploadCommand } from './ImageUploadCommand';
import { createToolbarButtonsPlugin } from '../../core';
import {
  EnhancedTableFigureNode,
  EnhancedTableFigureBodyNode,
  EnhancedTableFigureImageNode,
  EnhancedTableFigureTableNode,
  EnhancedTableFigureNotesNode,
  EnhancedTableFigureCapcoNode,
} from './EnhancedTableNodeSpec';
import { canNodeTypeReplaceBlockAt } from '../../utils/utils/canNodeTypeReplaceBlock';
import { PARAGRAPH } from './Constants';
import { EnhancedTableFigureView } from './EnhancedTableFigureView';
import { normalizeLegacyEnhancedTableFigureBodies } from './EnhancedTableNormalizer';

/**
 * Tiptap extension for the Enhanced Table/Figure (block-control) feature.
 *
 * Contributes the `enhanced_table_figure*` node specs via the
 * `EnhancedTableFigure*Node` Tiptap node extensions exported from
 * `./EnhancedTableNodeSpec`, and registers the ProseMirror plugin that
 * implements Backspace handling on empty notes, restricted paste/drop
 * inside figure containers, legacy body normalization and the
 * `enhanced_table_figure` node view.
 *
 * `new EnhancedTableFigure()` produces a Tiptap `Extension` — consumers
 * pass it through `LicitProps.plugins` unchanged.
 * @public
 */
export class EnhancedTableFigure extends Extension {
  /**
   * The inner ProseMirror plugin registered by `addProseMirrorPlugins`.
   * Exposed for tests and for call sites that still need the PM-level
   * `props`/`spec` surface.
   */
  readonly pm: Plugin;

  constructor() {
    super({name: 'enhancedTableFigure'});
    this.pm = this.createPMPlugin();
    this.config.addProseMirrorPlugins = () => [
      this.pm,
      createToolbarButtonsPlugin('enhancedTableFigureToolbarButtons', () => ({
        '[exposure] Insert Enhanced Table-Figure': [
          {
            ' Table': new EnhancedTableCommands('table'),
            ' Landscape Table': new EnhancedTableCommands('table', {
              withLandscapeSection: true,
            }),
            ' Landscape Figure': new ImageUploadCommand({
              withLandscapeSection: true,
            }),
            ' Image': new ImageUploadCommand(),
          },
        ],
      })),
    ];
    // Bundle the `enhanced_table_figure*` node extensions so a single
    // `new EnhancedTableFigure()` in `LicitProps.plugins` registers the
    // whole node family.
    this.config.addExtensions = () => [
      EnhancedTableFigureNode,
      EnhancedTableFigureBodyNode,
      EnhancedTableFigureImageNode,
      EnhancedTableFigureTableNode,
      EnhancedTableFigureNotesNode,
      EnhancedTableFigureCapcoNode,
    ];
  }

  /**
   * Legacy accessor — the bound `props` of the inner ProseMirror plugin.
   */
  get props(): Plugin['props'] {
    return this.pm.props;
  }

  /**
   * Legacy accessor — the `spec` of the inner ProseMirror plugin.
   */
  get spec(): Plugin['spec'] {
    return this.pm.spec;
  }

  /**
   * Legacy accessor — resolves this plugin's state from an editor state.
   * @param state - The editor state.
   * @returns The plugin state.
   */
  getState(state: EditorState): unknown {
    return this.pm.getState(state);
  }

  private createPMPlugin(): Plugin {
    return new Plugin({
      key: new PluginKey('EnhancedTableFigure'),
      state: {
        init(_config, _state) {
          // do nothing
        },
        apply(_tr, _set) {
          //do nothing
        },
      },
      props: {
        handleKeyDown(view, event) {
          if (event.key !== 'Backspace') {
            return false;
          }

          return removeEmptyNotesCommand(view.state, view.dispatch);
        },
        handlePaste(view, _event, slice) {
          return insertSliceInsideParent(view, slice);
        },
        handleDrop(view, _event, slice, _moved) {
          return insertSliceInsideParent(view, slice);
        },
        nodeViews: {
          enhanced_table_figure(node, view, getPos) {
            return new EnhancedTableFigureView(node, view, getPos);
          },
        },
      },
      appendTransaction(transactions, _oldState, newState) {
        if (!transactions.some((tr) => tr.docChanged)) {
          return null;
        }

        const tr = normalizeLegacyEnhancedTableFigureBodies(
          newState.tr,
          newState.schema
        );
        return tr.steps.length ? tr : null;
      },
      view(editorView) {
        void Promise.resolve().then(() => {
          if (editorView.isDestroyed) {
            return;
          }
          const tr = normalizeLegacyEnhancedTableFigureBodies(
            editorView.state.tr,
            editorView.state.schema
          );
          if (tr.steps.length) {
            editorView.dispatch(tr);
          }
        });
        return {};
      },
      });
  }
}

// Pasted or dropped slices can contain top-level blocks that the block
// containing the selection does not accept (e.g. a table inside
// enhanced_table_figure_notes). ProseMirror's default insertion moves such
// blocks outside the restrictive parent and splits the surrounding figure.
// Flatten disallowed top-level blocks to paragraphs instead.
function insertSliceInsideParent(view: EditorView, slice: Slice): boolean {
  const { doc, schema, selection } = view.state;
  const paragraphType = schema.nodes[PARAGRAPH];
  if (!paragraphType) {
    return false;
  }

  const isAllowed = (node: ProseMirrorNode) =>
    !node.isBlock ||
    canNodeTypeReplaceBlockAt(doc, selection.from, node.type);

  let hasDisallowedBlock = false;
  slice.content.forEach((node) => {
    if (!isAllowed(node)) {
      hasDisallowedBlock = true;
    }
  });
  if (!hasDisallowedBlock) {
    return false;
  }

  const children: ProseMirrorNode[] = [];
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

  const tr = view.state.tr
    .replaceSelection(Slice.maxOpen(Fragment.from(children)))
    .scrollIntoView();
  view.dispatch(tr);
  return true;
}
