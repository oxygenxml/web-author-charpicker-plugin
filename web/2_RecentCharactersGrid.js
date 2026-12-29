var RecentCharactersGrid = function (displayDialog, insertCharactersFn) {
  goog.ui.PopupMenu.call(this);

  this.actLikeDropdown_();
  this.addMoreSymbolsButton_(displayDialog);

  this.render();
  goog.dom.setProperties(this.getElement(), {'id': 'pickermenu'});
  this.getElement().setAttribute('aria-label', tr(msgs.INSERT_SPECIAL_CHARACTERS_));

  // add the characters grid before the "more symbols..." button
  this.insertCharacters_ = insertCharactersFn;
  this.addGridContainer_();
};
goog.inherits(RecentCharactersGrid, goog.ui.PopupMenu);

/**
 * The keys handled by the grid.
 * @private
 */
RecentCharactersGrid.KeyCodes_ = {
  TAB: 9, ENTER: 13, ESC: 27, SPACE: 32, END: 35, HOME: 36, LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40
};

RecentCharactersGrid.prototype.addMoreSymbolsButton_ = function (displayDialog) {
  var moreSymbols = new goog.ui.MenuItem(tr(msgs.MORE_SYMBOLS_) + '...');
  this.addChild(moreSymbols, true);
  moreSymbols.setId('moreSymbolsButton');
  goog.events.listen(moreSymbols, goog.ui.Component.EventType.ACTION, displayDialog);
};

RecentCharactersGrid.prototype.actLikeDropdown_ = function () {
  // Add classes so charpicker button gets the same styles as other dropdowns from the toolbar.
  if (!this.charPickerToolbarButton_) {
    this.charPickerToolbarButton_ = document.querySelector('[name=' + insertSpecialCharActionId + ']');
  }
  // Tell screen readers that the button opens a menu, and whether it is open.
  this.charPickerToolbarButton_.setAttribute('aria-haspopup', 'menu');
  this.charPickerToolbarButton_.setAttribute('aria-expanded', 'false');
  var gComponentEvent = goog.ui.Component.EventType;
  goog.events.listen(this, [gComponentEvent.SHOW, gComponentEvent.HIDE], e => {
    var isShown = e.type === gComponentEvent.SHOW;
    this.charPickerToolbarButton_.classList.toggle('goog-toolbar-menu-button-open', isShown);
    this.charPickerToolbarButton_.setAttribute('aria-expanded', String(isShown));
  });

  this.setToggleMode(true);
};

/**
 * overwrite the handleBlur function to prevent the popup from closing after inserting a character
 * @override
 */
RecentCharactersGrid.prototype.handleBlur = goog.nullFunction;

RecentCharactersGrid.prototype.addGridContainer_ = function () {
  var parentElement = this.getElement();
  var moreSymbolsButton = parentElement.firstChild;

  this.recentCharactersGrid_ = goog.dom.createDom('div', {
    className: 'goog-char-picker-grid recentCharactersGrid',
    id: 'simplePickerGrid',
    role: 'group'
  });
  var gEvents = goog.events.EventType;
  goog.events.listen(this.recentCharactersGrid_, gEvents.CLICK, this.quickInsertCharFromGrid_.bind(this));
  goog.events.listen(this.recentCharactersGrid_, gEvents.KEYDOWN, this.handleGridKeyDown_.bind(this));
  goog.events.listen(this.recentCharactersGrid_, 'focusin',this.handleGridFocusIn_.bind(this));
  parentElement.insertBefore(this.recentCharactersGrid_, moreSymbolsButton);
};

RecentCharactersGrid.prototype.showRecentGrid = function () {
  var characters = getRecentChars();
  this.displayRecentCharacters_(characters);
  // Remember where the focus was, to give it back when the menu is closed from the keyboard.
  this.focusedBeforeShow_ = document.activeElement;
  this.lastGridColumn_ = 0;
  this.showAtElement(
    this.charPickerToolbarButton_,
    goog.positioning.Corner.BOTTOM_START);
  var firstCell = this.recentCharactersGrid_.firstElementChild;
  if (this.isVisible() && firstCell) {
    firstCell.focus();
  }
};

/**
 * Close the menu and give the focus back to the element that had it before the menu was shown.
 * @private
 */
RecentCharactersGrid.prototype.hideAndRestoreFocus_ = function () {
  this.hide();
  var toFocus = this.focusedBeforeShow_;
  this.focusedBeforeShow_ = null;
  if (toFocus && document.body.contains(toFocus)) {
    toFocus.focus();
  }
};

/**
 * @return {number} The number of cells on the first row of the grid.
 * @private
 */
RecentCharactersGrid.prototype.getGridColumnCount_ = function () {
  var cells = this.recentCharactersGrid_.children;
  var count = 0;
  while (count < cells.length && cells[count].offsetTop === cells[0].offsetTop) {
    count++;
  }
  return count || 1;
};

/**
 * Move the focus to a cell of the grid.
 * @param {number} index The index of the cell.
 * @private
 */
RecentCharactersGrid.prototype.focusGridCell_ = function (index) {
  var cell = this.recentCharactersGrid_.children[index];
  if (cell) {
    this.lastGridColumn_ = index % this.getGridColumnCount_();
    cell.focus();
  }
};

/**
 * Keep a single cell in the tab order (the focused one) and drop the highlight of "More symbols".
 * @param {goog.events.BrowserEvent} e The focusin event.
 * @private
 */
RecentCharactersGrid.prototype.handleGridFocusIn_ = function (e) {
  if (goog.dom.classlist.contains(e.target, 'goog-flat-button')) {
    var cells = this.recentCharactersGrid_.children;
    for (var i = 0; i < cells.length; i++) {
      cells[i].tabIndex = cells[i] === e.target ? 0 : -1;
    }
    this.setHighlightedIndex(-1);
  }
};

/**
 * Keyboard navigation inside the grid.
 * @param {goog.events.BrowserEvent} e The keydown event.
 * @private
 */
RecentCharactersGrid.prototype.handleGridKeyDown_ = function (e) {
  var cells = this.recentCharactersGrid_.children;
  var index = Array.prototype.indexOf.call(cells, e.target);
  if (index === -1) {
    return;
  }
  var keyCodes = RecentCharactersGrid.KeyCodes_;
  var isTab = e.keyCode === keyCodes.TAB && !e.ctrlKey && !e.altKey && !e.metaKey;
  var isGridBoundary = (e.keyCode === keyCodes.HOME || e.keyCode === keyCodes.END) &&
    e.ctrlKey && !e.shiftKey && !e.altKey && !e.metaKey;
  if ((e.ctrlKey || e.shiftKey || e.altKey || e.metaKey) && !isTab && !isGridBoundary) {
    return;
  }
  var count = cells.length;
  var cols = this.getGridColumnCount_();
  var rowStart = index - index % cols;
  var rowEnd = Math.min(rowStart + cols - 1, count - 1);
  var step = getComputedStyle(this.recentCharactersGrid_).direction === 'rtl' ? -1 : 1;
  var next = index;

  switch (e.keyCode) {
    case keyCodes.RIGHT:
      next = index + step;
      break;
    case keyCodes.LEFT:
      next = index - step;
      break;
    case keyCodes.UP:
      next = index - cols;
      break;
    case keyCodes.DOWN:
      if (index + cols < count) {
        next = index + cols;
      } else if (rowEnd < count - 1) {
        // The last row is shorter.
        next = count - 1;
      } else {
        // Leave the grid, to the "More symbols" item.
        this.getKeyEventTarget().focus();
        this.setHighlightedIndex(0);
      }
      break;
    case keyCodes.HOME:
      next = e.ctrlKey ? 0 : rowStart;
      break;
    case keyCodes.END:
      next = e.ctrlKey ? count - 1 : rowEnd;
      break;
    case keyCodes.ENTER:
    case keyCodes.SPACE:
      // Inserting moves the focus to the editor, so close the menu instead of leaving it open
      // without focus. A mouse user can keep clicking cells, a keyboard user could not reach them.
      this.insertCharacters_([e.target.textContent]);
      this.announceInsertedCharacter_(e.target);
      this.hide();
      break;
    case keyCodes.TAB:
      this.hideAndRestoreFocus_();
      e.stopPropagation();
      return;
    case keyCodes.ESC:
      this.hideAndRestoreFocus_();
      break;
    default:
      return;
  }
  // The key was handled here, keep it away from the menu and from the editor.
  e.preventDefault();
  e.stopPropagation();
  if (next !== index && next >= 0 && next < count) {
    this.focusGridCell_(next);
  }
};

/**
 * Keys pressed while the focus is on the menu itself ("More symbols" item).
 * @override
 */
RecentCharactersGrid.prototype.handleKeyEventInternal = function (e) {
  var keyCodes = RecentCharactersGrid.KeyCodes_;
  if (e.ctrlKey || e.altKey || e.metaKey || (e.shiftKey && e.keyCode !== keyCodes.TAB)) {
    return false;
  }
  if (e.keyCode === keyCodes.TAB) {
    this.hideAndRestoreFocus_();
    return false;
  }
  if (e.keyCode === keyCodes.ESC) {
    this.hideAndRestoreFocus_();
    return true;
  }
  var count = this.recentCharactersGrid_ ? this.recentCharactersGrid_.children.length : 0;
  if (e.keyCode === keyCodes.UP && count) {
    // Back to the last row of the grid, on the column the user left from.
    var cols = this.getGridColumnCount_();
    var lastRowStart = Math.floor((count - 1) / cols) * cols;
    this.focusGridCell_(Math.min(lastRowStart + (this.lastGridColumn_ || 0), count - 1));
    return true;
  }
  return RecentCharactersGrid.superClass_.handleKeyEventInternal.call(this, e);
};


/**
 * Get the current character tooltip.
 * @param {String} character The character to display the tooltip for.
 * @param {Object.<string, string>} usedCharactersTitles Mapping of used characters to their titles.
 * @private
 */
RecentCharactersGrid.prototype.getToolTip_ = function(character, usedCharactersTitles) {
  var hexText = 'U+' + character.codePointAt(0).toString(16).toUpperCase();
  var title = this.getCharacterName_(character, usedCharactersTitles);
  return title ? title + " (" + hexText + ")" : hexText;
};

/**
 * @param {String} character The character.
 * @param {Object.<string, string>} usedCharactersTitles Mapping of used characters to their titles.
 * @return {string|undefined} The name of the character, if it is known.
 * @private
 */
RecentCharactersGrid.prototype.getCharacterName_ = function(character, usedCharactersTitles) {
  return usedCharactersTitles['\'' + character + '\''] || defaultRecentCharacterNames[character];
};

/**
 * Make screen readers say which character was inserted, without moving the focus.
 * @param {Element} cell The grid cell of the inserted character.
 * @private
 */
RecentCharactersGrid.prototype.announceInsertedCharacter_ = function (cell) {
  if (!this.statusElement_) {
    // Not visible, read by screen readers when its text changes.
    this.statusElement_ = goog.dom.createDom('div', {
      className: 'charp-visually-hidden',
      role: 'status',
      'aria-live': 'polite'
    });
    document.body.appendChild(this.statusElement_);
  }
  var status = this.statusElement_;
  var name = cell.getAttribute('data-char-name') || cell.textContent;
  // Empty it first, so the same message is announced again when it is repeated.
  status.textContent = '';
  setTimeout(function () {
    status.textContent = tr(msgs.CHARACTER_ADDED_).replace('{$NAME}', name);
  }, 50);
};

/** @override */
RecentCharactersGrid.prototype.disposeInternal = function () {
  RecentCharactersGrid.superClass_.disposeInternal.call(this);
  goog.dom.removeNode(this.statusElement_);
};

/**
 * Render the recent characters grid.
 * @param {Array<String>} characters The characters to display in the grid.
 * @private
 */
RecentCharactersGrid.prototype.displayRecentCharacters_ = function (characters) {
  /* remove all recent characters to add the new ones again */
  goog.dom.removeChildren(this.recentCharactersGrid_);

  /* Add the characters to the container */
  var usedCharactersTitles = getUsedCharsTitles();
  var isFirst = true;
  for (var character of characters) {
    var tooltip = this.getToolTip_(character, usedCharactersTitles);
    var name = this.getCharacterName_(character, usedCharactersTitles);
    var cell = goog.dom.createDom(
      'div', { className: 'goog-inline-block goog-flat-button char-select-button',
        // Only one cell is in the tab order, the others are reached with the arrow keys.
        tabIndex: isFirst ? 0 : -1,
        'role': 'menuitem',
        'title' : tooltip
      },
      character);
    if (name) {
      // Same text as the tooltip, so screen readers do not read both. Without a known name
      // there is no label: the character itself is read, which is better than its code alone.
      cell.setAttribute('aria-label', tooltip);
      cell.setAttribute('data-char-name', name);
    }
    this.recentCharactersGrid_.appendChild(cell);
    isFirst = false;
  }
};

/**
 * Insert a special character from the quick insert grid.
 * @param {goog.events.EventType.CLICK} e The click event.
 * @private
 */
RecentCharactersGrid.prototype.quickInsertCharFromGrid_ = function (e) {
  if (goog.dom.classlist.contains(e.target, 'goog-flat-button')) {
    this.insertCharacters_([e.target.textContent]);
    this.announceInsertedCharacter_(e.target);
  }
};
