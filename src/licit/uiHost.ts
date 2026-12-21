/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { EditorState } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import type { UICommand } from '../core/UICommand';
import { getEditorRuntime } from '../commands/runtimePlugin';

/**
 * Handle returned by {@link EditorUiHost} surface methods for surfaces that
 * stay open (anchored menus, tooltips, node decorations). Mirrors the
 * removed `PopUpHandle`/`PopUpView` lifecycle: the host owns the rendered
 * view; licit drives it through this handle.
 */
export interface UiHandle {
  /**
   * Re-render the surface with replacement props (optional — hosts may
   * ignore it when the surface is stateless).
   * @param props - The next props for the surface.
   */
  update?(props: unknown): void;
  /**
   * Close the surface. `value` is the user's result for input surfaces;
   * for menus/tooltips it is usually ignored.
   * @param value - The value the surface closed with.
   */
  close(value?: unknown): void;
  /**
   * Tear the surface down without producing a result (view destroyed,
   * node deleted, etc.). Defaults to `close()` when omitted.
   */
  destroy?(): void;
}

/** Point in viewport coordinates used when no anchor element exists. */
export interface UiPoint {
  x: number;
  y: number;
}

/**
 * A normalized menu entry delivered to the host. The feature owns the
 * semantics (`onClick`, `disabled`); the host owns rendering.
 */
export interface UiMenuItem {
  /** Optional stable key — defaults to `label`. */
  id?: string;
  /** Visible label (or a pre-rendered icon node name for icon menus). */
  label: string;
  /** Optional secondary hint text (shortcut, detail). */
  hint?: string;
  /** Optional icon name — interpreted by the host's icon set. */
  icon?: string;
  /** When true the item renders disabled and cannot be activated. */
  disabled?: boolean;
  /** When true a separator renders before this item. */
  separatorBefore?: boolean;
  /** When true the item remains sticky at the top while the menu scrolls. */
  pinned?: boolean;
  /**
   * When false the item is exempt from the menu's search filter and stays
   * visible while the rest of the list is filtered (used for the pinned
   * actions in the styles menu). Defaults to filterable.
   */
  filterable?: boolean;
  /** Optional font family applied to the item label (used by font pickers). */
  fontFamily?: string;
  /** Optional sample text rendered in a trailing preview column. */
  previewText?: string;
  /** Inline style map applied to {@link previewText}. */
  previewStyle?: Record<string, string>;
  /** Activate the item. Called by the host on click/Enter. */
  onClick?: () => void;
  /** Optional child items rendered as a flyout submenu. */
  items?: UiMenuItem[];
  /**
   * Optional secondary action rendered alongside the item (e.g. the
   * delete affordance on custom CAPCO entries). Receives the clicked
   * affordance element so follow-up surfaces can anchor next to it.
   */
  onSecondaryAction?: (anchor?: HTMLElement | null) => void;
}

// ---------------------------------------------------------------------------
// Anchored surface requests (host returns a {@link UiHandle})
// ---------------------------------------------------------------------------

/** Generic anchored menu (floating menu, capco menu, table cell menu...). */
export interface UiMenuRequest {
  /** Element the menu is anchored to. */
  anchor?: HTMLElement | null;
  /** Viewport coordinates — used when no anchor element is available. */
  contextPos?: UiPoint;
  /** Prefer rendering above the anchor when space allows. */
  preferAbove?: boolean;
  /** Items to render. */
  items: UiMenuItem[];
  /** Called when the menu closes for any reason. */
  onClose: () => void;
  /** Feature-specific context passed through for host styling/behavior. */
  context?: unknown;
  /** Optional item id highlighted as active when the menu opens. */
  activeId?: string;
}

/** Floating menu open request — the feature's own item/context model. */
export interface FloatingMenuUiRequest {
  anchor?: HTMLElement | null;
  contextPos?: UiPoint;
  /** Items resolved by the plugin for this open. */
  items: import('../plugins/floating-menu/model').FloatingMenuItem[];
  /** Context handed to each item's `isEnabled`/`onClick`. */
  context: import('../plugins/floating-menu/model').FloatingMenuContext;
  /** Hide items not flagged `showInReadOnly`. */
  isReadonly: boolean;
  onClose: () => void;
}

/**
 * Floating-menu render request for a shell already owned, positioned, and
 * lifecycle-managed by the floating-menu extension. Unlike
 * {@link FloatingMenuUiRequest}, the host must render inside `element`
 * rather than creating and positioning a separate surface.
 */
export interface FloatingMenuMountUiRequest {
  /** Empty shell owned by the extension; render only inside this element. */
  element: HTMLElement;
  /** Items resolved by the extension for this open. */
  items: import('../plugins/floating-menu/model').FloatingMenuItem[];
  /** Context handed to each item's `isEnabled`/`onClick`. */
  context: import('../plugins/floating-menu/model').FloatingMenuContext;
  /** Hide items not flagged `showInReadOnly`. */
  isReadonly: boolean;
}

/** Link hover tooltip (open/change/remove). */
export interface LinkTooltipUiRequest {
  anchor?: HTMLElement | null;
  href: string;
  selectionId?: string;
  onEdit: (view: EditorView) => void;
  onRemove: (view: EditorView) => void;
  onOpen: (view: EditorView) => void;
  onCancel: (view: EditorView) => void;
  /**
   * Host calls this when the pointer enters the tooltip surface so the
   * plugin can cancel a pending close (hover-keep-alive).
   */
  onTooltipEnter?: () => void;
  onClose: () => void;
  editorView: EditorView;
}

/** Citation hover submenu (open/edit/remove). */
export interface CitationSubMenuUiRequest {
  anchor?: HTMLElement | null;
  href: string;
  editable: boolean;
  onEdit: () => void;
  onRemove: () => void;
  onCancel: () => void;
  onMouseOut?: () => void;
}

/** Info-icon hover submenu. */
export interface InfoSubMenuUiRequest {
  anchor?: HTMLElement | null;
  editorView: EditorView;
  onEdit: () => void;
  onRemove: () => void;
  onMouseOut?: () => void;
}

/** Custom-style dropdown / hover submenu. */
export interface StylesMenuUiRequest {
  anchor?: HTMLElement | null;
  contextPos?: UiPoint;
  items: UiMenuItem[];
  /** Active style name (rendered highlighted). */
  activeStyleName?: string;
  /**
   * When true the host renders a search field above the item list that
   * filters items on their label (items with `filterable: false` stay
   * visible).
   */
  searchable?: boolean;
  onClose: () => void;
}

/** CAPCO right-click menu — items already carry their actions. */
export interface CapcoMenuUiRequest {
  contextPos: UiPoint;
  items: UiMenuItem[];
  onClose: () => void;
}

/** List-style-type dropdown. */
export interface ListTypeMenuUiRequest {
  anchor: HTMLElement;
  items: UiMenuItem[];
  /** Currently active list style key. */
  active?: string;
  onClose: () => void;
}

/** One command-group value: either a leaf command or nested submenu groups. */
export type UiCommandMenuEntry =
  | UICommand
  | Array<Record<string, UiCommandMenuEntry>>;

/**
 * Table-cell options menu anchored at the cell's top-right corner. The host
 * renders a trigger button + dropdown of the supplied command groups:
 * each entry's `isEnabled(state)` drives disabled state and activation
 * calls `command.execute(state, dispatch, view, event)`.
 */
export interface TableCellMenuUiRequest {
  /** The `td`/`th` element the trigger anchors to. */
  anchor: HTMLElement;
  editorView: EditorView;
  editorState: EditorState;
  /** Label → command groups for the dropdown (see `TABLE_COMMANDS_GROUP`). */
  commandGroups: Array<Record<string, UiCommandMenuEntry>>;
  /** The cell's row node when inside a `CellSelection`. */
  actionNode?: unknown;
  /** Called when the trigger/menu disappears. */
  onClose: () => void;
}

/**
 * Node-view trigger handle (block-control button). The node view creates an
 * empty `container` element as a layout anchor inside its DOM; the host
 * renders the trigger into it and calls `onTrigger` with the rendered
 * element (used as the anchor for a subsequent {@link EditorUiHost.openMenu}).
 */
export interface NodeHandleUiRequest {
  /** Empty element inside the node view the host renders into/beside. */
  container: HTMLElement;
  /** Accessibility label / tooltip. */
  label?: string;
  /** Optional icon name interpreted by the host's icon set. */
  icon?: string;
  /** Called when the user activates the rendered trigger. */
  onTrigger: (anchor: HTMLElement) => void;
}

/**
 * Node-view decoration the host renders into (or beside) `container` —
 * e.g. image/video resize boxes. `container` is inside the node view's DOM;
 * the host mounts its UI there or overlays it.
 */
export interface ResizeBoxUiRequest {
  /** Container inside the node view the decoration anchors to. */
  container: HTMLElement;
  /** Current pixel dimensions of the media. */
  width: number;
  height: number;
  /** Minimum allowed size. */
  minWidth?: number;
  minHeight?: number;
  /** Called continuously while the user resizes. */
  onResize: (size: { width: number; height: number }) => void;
  /** Called when the decoration should disappear. */
  onClose: () => void;
}

// ---------------------------------------------------------------------------
// Prompt requests (host returns a Promise resolved with the user's input or
// `undefined` on cancel — matches the removed `waitForUserInput` contract)
// ---------------------------------------------------------------------------

/** Color picker (text color, highlight, table colors, vignette). */
export interface ColorPromptRequest {
  anchor?: HTMLElement | null;
  /** Current hex value of the mark, when known. */
  hex?: string | null;
  /** Current text color (for contrast display), when known. */
  textColor?: string | null;
  /** Show the "no color" checkbox (table background uses this). */
  showCheckbox?: boolean;
  /** Surface variant — lets hosts distinguish text-color vs highlight. */
  variant?: 'text' | 'highlight' | 'table';
}

/** Table grid-size picker. */
export interface TableGridPromptRequest {
  anchor?: HTMLElement | null;
}

/** Document layout (page size / orientation) editor. */
export interface DocLayoutPromptRequest {
  anchor?: HTMLElement | null;
  /** Current doc attrs (`width`, `layout`, ...) shown as initial values. */
  initialValue?: Record<string, unknown>;
}

/** Image URL entry dialog. */
export interface ImageUrlPromptRequest {
  anchor?: HTMLElement | null;
  src?: string;
  alt?: string;
  title?: string;
}

/** Image upload dialog. */
export interface ImageUploadPromptRequest {
  anchor?: HTMLElement | null;
}

/** Inline image editor (URL/alt/title). */
export interface ImageInlinePromptRequest {
  anchor?: HTMLElement | null;
  src?: string;
  alt?: string;
  title?: string;
  width?: number;
  height?: number;
}

/** Image size-fit editor (resize to fit container). */
export interface ImageSizeFitPromptRequest {
  width: number;
  height: number;
  maxWidth?: number;
  originalWidth?: number;
  originalHeight?: number;
  canReset?: boolean;
}

/** Video properties editor (id/url/size). */
export interface VideoPromptRequest {
  anchor?: HTMLElement | null;
  id?: string;
  src?: string;
  width?: number;
  height?: number;
}

/** Video upload dialog. */
export interface VideoUploadPromptRequest {
  anchor?: HTMLElement | null;
}

/** Image crop dialog — resolves with `{crop, cropData, croppedBase64}`. */
export interface ImageCropPromptRequest {
  src: string;
  crop?: unknown;
}

/** Custom-style editor dialog (create/edit style). */
export interface StyleEditorPromptRequest {
  mode?: 'create' | 'edit';
  styleName?: string;
  style?: unknown;
  styles?: unknown;
  editorView?: EditorView;
}

/** Raw JSON style editor. */
export interface JsonEditorPromptRequest {
  json?: unknown;
}

/** Citation add/edit dialog. */
export interface CitationPromptRequest {
  mode: 'create' | 'modify';
  editorView: EditorView;
  referenceId?: string;
  citation?: unknown;
  buildSourceText?: unknown;
  citableMaterial?: unknown;
  capcoService?: unknown;
}

/** Citation source search dialog. */
export interface CitationSearchPromptRequest {
  editorView: EditorView;
}

/** Info-icon create/edit dialog. */
export interface InfoIconPromptRequest {
  editorView: EditorView;
  infoIcon?: unknown;
  mode?: 'create' | 'edit';
  position?: number;
}

/**
 * One entry in the table-style picker — the data the removed DOM view
 * needed to render a preview row (label, numbering sample, bullet glyph,
 * boldness hints, raw style props the host may map onto preview CSS).
 */
export interface TableStyleMenuEntry {
  styleName: string;
  /** Numbering sample text (e.g. "1.", "(a)") when the style numbers. */
  level?: string;
  /** Show the level sample in bold. */
  boldNumbering?: boolean;
  /** Bullet glyph when the style uses bullets. */
  bulletSymbol?: string;
  bulletColor?: string;
  /** Style applies bold to partial words. */
  boldPartial?: boolean;
  /** Style applies bold to whole sentences. */
  boldSentence?: boolean;
  /** Raw resolved style props for preview styling. */
  previewStyle?: Record<string, unknown>;
}

/** Table style picker — resolves with the selected `styleName`, or
 *  `undefined` on cancel. */
export interface TableStylePromptRequest {
  anchor?: HTMLElement | null;
  /** Entries to render, in menu order. */
  styles: TableStyleMenuEntry[];
  /** Currently applied table style name (highlighted). */
  selectedStyleName?: string | null;
  /** Whether the host should show the "edit style" affordance. */
  canEditStyle?: boolean;
}

/** Simple modal alert. */
export interface AlertPromptRequest {
  title?: string;
  content?: string;
}

/**
 * Host-supplied UI surfaces. Every method is optional: an unhandled surface
 * is a no-op (menus don't open; prompts resolve `undefined` which commands
 * treat as cancel). Reachable from editor state via {@link getUiHost}.
 */
export interface EditorUiHost {
  // --- anchored surfaces ---
  openFloatingMenu?(req: FloatingMenuUiRequest): UiHandle | null | undefined;
  mountFloatingMenu?(req: FloatingMenuMountUiRequest): UiHandle | null | undefined;
  openCapcoMenu?(req: CapcoMenuUiRequest): UiHandle | null | undefined;
  openLinkTooltip?(req: LinkTooltipUiRequest): UiHandle | null | undefined;
  openCitationSubMenu?(req: CitationSubMenuUiRequest): UiHandle | null | undefined;
  openInfoSubMenu?(req: InfoSubMenuUiRequest): UiHandle | null | undefined;
  openStylesMenu?(req: StylesMenuUiRequest): UiHandle | null | undefined;
  openListTypeMenu?(req: ListTypeMenuUiRequest): UiHandle | null | undefined;
  openMenu?(req: UiMenuRequest): UiHandle | null | undefined;
  openTableCellMenu?(req: TableCellMenuUiRequest): UiHandle | null | undefined;
  attachNodeHandle?(req: NodeHandleUiRequest): UiHandle | null | undefined;
  attachResizeBox?(req: ResizeBoxUiRequest): UiHandle | null | undefined;

  // --- prompts ---
  promptColor?(req: ColorPromptRequest): Promise<unknown>;
  promptTableGrid?(req: TableGridPromptRequest): Promise<unknown>;
  promptDocLayout?(req: DocLayoutPromptRequest): Promise<unknown>;
  promptImageUrl?(req: ImageUrlPromptRequest): Promise<unknown>;
  promptImageUpload?(req: ImageUploadPromptRequest): Promise<unknown>;
  promptImageInline?(req: ImageInlinePromptRequest): Promise<unknown>;
  promptImageSizeFit?(req: ImageSizeFitPromptRequest): Promise<unknown>;
  promptVideo?(req: VideoPromptRequest): Promise<unknown>;
  promptVideoUpload?(req: VideoUploadPromptRequest): Promise<unknown>;
  promptImageCrop?(req: ImageCropPromptRequest): Promise<unknown>;
  promptStyleEditor?(req: StyleEditorPromptRequest): Promise<unknown>;
  promptJsonEditor?(req: JsonEditorPromptRequest): Promise<unknown>;
  promptCitation?(req: CitationPromptRequest): Promise<unknown>;
  promptCitationSearch?(req: CitationSearchPromptRequest): Promise<unknown>;
  promptInfoIcon?(req: InfoIconPromptRequest): Promise<unknown>;
  promptTableStyle?(req: TableStylePromptRequest): Promise<unknown>;
  promptAlert?(req: AlertPromptRequest): Promise<unknown>;
}

/**
 * Read the host-UI surface from editor state. Returns `undefined` when no
 * runtime/UI host is registered — every UI surface is a no-op in that case,
 * which is what makes the editor headless.
 *
 * @param state - The editor state (carries the runtime plugin).
 * @returns The registered {@link EditorUiHost}, if any.
 */
export function getUiHost(state: EditorState | undefined): EditorUiHost | undefined {
  return getEditorRuntime(state)?.ui;
}
