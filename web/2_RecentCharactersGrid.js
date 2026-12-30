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
  this.gridNavigation_ = new GridKeyboardNavigation(this.recentCharactersGrid_, 'char-select-button', {
    onActivate: this.insertFromKeyboard_.bind(this),
    // Drop the highlight of "More symbols".
    onFocus: this.setHighlightedIndex.bind(this, -1)
  });
  parentElement.insertBefore(this.recentCharactersGrid_, moreSymbolsButton);
};

RecentCharactersGrid.prototype.showRecentGrid = function () {
  var characters = getRecentChars();
  this.displayRecentCharacters_(characters);
  // Remember where the focus was, to give it back when the menu is closed from the keyboard.
  this.focusedBeforeShow_ = document.activeElement;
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
 * Insert a character from the keyboard.
 * @param {Element} cell The grid cell of the character.
 * @private
 */
RecentCharactersGrid.prototype.insertFromKeyboard_ = function (cell) {
  // Inserting moves the focus to the editor, so close the menu instead of leaving it open
  // without focus. A mouse user can keep clicking cells, a keyboard user could not reach them.
  this.insertCharacters_([cell.textContent]);
  this.announceInsertedCharacter_(cell);
  this.hide();
};

/**
 * Keys pressed on the "More symbols" item, and those which the grid does not handle.
 * @override
 */
RecentCharactersGrid.prototype.handleKeyEventInternal = function (e) {
  var keyCodes = goog.events.KeyCodes;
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
  if (e.keyCode === keyCodes.UP) {
    // Back to the character the user left from, which is still the tab stop of the grid.
    this.recentCharactersGrid_.querySelector('[tabindex="0"]').focus();
    return true;
  }
  if (e.keyCode === keyCodes.DOWN) {
    // Leave the grid, the menu highlights "More symbols".
    this.getKeyEventTarget().focus();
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
  for (var character of characters) {
    var tooltip = this.getToolTip_(character, usedCharactersTitles);
    var name = this.getCharacterName_(character, usedCharactersTitles);
    var cell = goog.dom.createDom(
      'div', { className: 'goog-inline-block goog-flat-button char-select-button',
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
  }
  this.gridNavigation_.refresh();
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
