/**
 * Action that inserts special characters, from the quick-pick grid or the full dialog.
 * @param editor The editor.
 * @constructor
 */
function InsertFromMenuAction (editor) {
  sync.actions.Action.call(this, {
    description: tr(msgs.INSERT_SPECIAL_CHARACTERS_),
    displayName: 'insert from menu'
  });
  this.editor_ = editor;

  this.timeoutFunction_ = null;

  this.pluginResourcesFolder_ = 'char-picker';

  this.tabSelectedClass_ = 'charp-show';

  this.lastCharacterSearchItemName_ = 'lastCharacterSearch';
}
goog.inherits(InsertFromMenuAction, sync.actions.Action);

InsertFromMenuAction.prototype.isEnabled = function () {
  return !sync.util.isInReadOnlyContent.apply(this.editor_.getSelectionManager().getSelection()) &&
    !this.editor_.getReadOnlyState().readOnly;
};

InsertFromMenuAction.prototype.actionPerformed = function (callback) {
  var csmenu = this.csmenu_;
  if (csmenu.isOrWasRecentlyVisible()) {
    csmenu.hide();
  } else {
    csmenu.showRecentGrid();
  }
  callback && callback();
};

/**
 * @param {Array.<string>} characters
 * @private
 */
InsertFromMenuAction.prototype.insertCharacters_ = function (characters) {
  var actionsExecutor = this.editor_.getEditingSupport().actionsExecutor;
  var actionsManager = this.editor_.getActionsManager();

  actionsExecutor.executeAction(new sync.actions.Action({
    execute: () => {
      return new Promise(resolve => {
        actionsManager.invokeOperation(
          'ro.sync.ecss.extensions.commons.operations.InsertOrReplaceTextOperation',
          {text: characters.join('')},
          function () {
            addNewRecentCharacters(characters.splice(0).reverse());
            resolve(characters);
          }
        );
      });
    }
  }));
};

InsertFromMenuAction.prototype.init = function () {
  window.charsToBeInserted = [];
  window.charsToBeInsertedTitles = {};
  this.csmenu_ = new RecentCharactersGrid(this.displayDialog_.bind(this), this.insertCharacters_.bind(this));
};

InsertFromMenuAction.prototype.getCategoriesToRemove = function () {
  return sync.options.PluginsOptions.getClientOption('charp.remove_categories');
};

InsertFromMenuAction.prototype.isCategoriesTabEnabled = function () {
  var removeCategories = this.getCategoriesToRemove();
  return !removeCategories || removeCategories.indexOf('*') === -1;
};

InsertFromMenuAction.prototype.renderByCategoriesTab = function () {
  return this.isCategoriesTabEnabled() ?
    goog.dom.createDom('div', { className: 'goog-tab', 'data-target-id': 'charpicker-advanced'},
      goog.dom.createDom('span', {title: tr(msgs.BY_CATEGORIES_OR_HEX_CODE_)}, tr(msgs.BY_CATEGORIES_))) :
    null;
};

InsertFromMenuAction.prototype.renderByCategoriesTabContent = function () {
  var charPickerAdvanced;
  if (this.isCategoriesTabEnabled()) {
    charPickerAdvanced = goog.dom.createDom('div', { id: 'charpicker-advanced' });
    this.charPickerIframe_ = goog.dom.createDom('iframe', {
      id: 'charpickeriframe',
      src:  this.getIframeUrl_()
    });
    charPickerAdvanced.appendChild(this.charPickerIframe_);
  }
  return charPickerAdvanced;
};

/**
 * Create the charpicker dialog.
 * @private
 */
InsertFromMenuAction.prototype.createCharPickerDialog_ = function () {
  var cD = goog.dom.createDom;
  if (!this.foundByNameList_) {
    this.nameInput_ = getNameInput();
    this.foundByNameList_ = cD('div', { id: 'foundByNameList', role: 'grid',
      'aria-label': tr(msgs.SEARCH_RESULTS_), 'aria-describedby': 'charpicker-grid-instructions' });
    this.foundByNameResizeObserver_ = new ResizeObserver(goog.bind(this.updateResultRows_, this));
    this.foundByNameResizeObserver_.observe(this.foundByNameList_);
    this.foundByNameNavigation_ = new GridKeyboardNavigation(this.foundByNameList_, 'characterListSymbol', {
      // The focus stays on the result, so more characters can be added from the keyboard.
      onActivate: function (target) {
        var selectedCharsInput = addCharToBeInserted(target);
        announceCharPickerStatus(
          tr(msgs.CHARACTER_ADDED_).replace('{$NAME}', target.getAttribute('data-symbol-name') || target.textContent) +
          '. ' + tr(msgs.SELECTED_CHARACTERS_) + ' ' + selectedCharsInput.value);
      },
      onFocus: updateCharPreviewInternal
    });

    var tabBarClasses = 'goog-tab-bar goog-tab-bar-top';
    if (! this.isCategoriesTabEnabled()) {
      tabBarClasses += ' no-categories';
    }
    var tabContainer = cD('div', {style: 'display: flex; flex-direction: column; flex-grow: 1; min-height: 0;'},
      cD('div', {id: 'charp-tabbar', className: tabBarClasses },
        cD('div', {className: 'goog-tab goog-tab-selected', 'data-target-id': 'charpicker-search-by-name'},
          tr(msgs.BY_NAME_)),
        this.renderByCategoriesTab()
      ),
      cD('div', {id: 'charp-tabbar-content'},
        cD('div', { id: 'charpicker-search-by-name', className: this.tabSelectedClass_ },
          cD('div', { style: 'line-height: 1.2em; height: 57px; flex-shrink: 0;' },
            cD('label', { for: 'searchName', style: 'white-space: nowrap' }, tr(msgs.NAME_OF_CHARACTER_)),
            this.nameInput_
          ),
          cD('div', { id: 'charpicker-grid-instructions', className: 'charp-visually-hidden' },
            tr(msgs.SEARCH_RESULTS_INSTRUCTIONS_)),
          this.foundByNameList_,
          cD('div', { id: 'previewCharacterDetails'})
        ),
        this.renderByCategoriesTabContent()
      )
    );


    var dialog = this.getDialog();
    var dialogElement = dialog.getElement();
    dialogElement.id = 'charPicker';
    goog.dom.appendChild(dialogElement, tabContainer);

    if (this.isCategoriesTabEnabled()) {
      var tabBar = new goog.ui.TabBar();
      tabBar.decorate(document.querySelector('#charp-tabbar'));
      goog.events.listen(tabBar, goog.ui.Component.EventType.SELECT, goog.bind(this.selectTab_, this));
    }

    dialogElement.parentElement.classList.add("dialogContainer");

    var gEvents = goog.events.EventType;
    goog.events.listen(this.foundByNameList_, [ gEvents.MOUSEOVER, gEvents.CLICK ], updateCharPreview);
    goog.events.listen(this.nameInput_, gEvents.KEYDOWN, goog.bind(this.findCharOnEnter_, this));
    goog.events.listen(this.nameInput_, gEvents.INPUT, goog.bind(this.findCharAfterInput_, this));

    var readOnlyInput = getReadOnlyInput();
    var removeLastCharButton = getRemoveLastCharButton();
    var div = cD('div', { 'id': 'selectedCharsWrapper' },
      cD('label', { style:'display: inline-block; margin-right:10px;', for: readOnlyInputId }, tr(msgs.SELECTED_CHARACTERS_)),
      cD('span', {style: 'display: inline-flex; white-space: nowrap;'},
        readOnlyInput,
        removeLastCharButton)
    );

    goog.dom.appendChild(dialog.getElement(), div);

    readOnlyInput.scrollTop = readOnlyInput.scrollHeight;
    goog.events.listen(removeLastCharButton, gEvents.CLICK, function(){
      readOnlyInput.value = '';
      var removedChar = charsToBeInserted.pop();
      for(var char of charsToBeInserted){
        readOnlyInput.value += char;
      }
      // The focus stays on the button, so it can be pressed again. Tell screen readers what changed.
      if (removedChar) {
        var removedTitle = charsToBeInsertedTitles['\'' + removedChar + '\''] || removedChar;
        announceCharPickerStatus(
          tr(msgs.CHARACTER_REMOVED_).replace('{$NAME}', removedTitle) +
          '. ' + tr(msgs.SELECTED_CHARACTERS_) + ' ' + readOnlyInput.value);
      }
    });
    // Not visible, read by screen readers when its text changes.
    goog.dom.appendChild(dialog.getElement(), cD('div', {
      id: charPickerStatusId,
      className: 'charp-visually-hidden',
      role: 'status',
      'aria-live': 'polite'
    }));
    this.readOnlyInput_ = readOnlyInput;
  }
};

/**
 * @param {goog.events.Event} e The tab select event.
 * @private
 */
InsertFromMenuAction.prototype.selectTab_ = function(e) {
  var tabSelected = e.target.getElement();
  var showContentId = goog.dom.dataset.get(tabSelected, 'targetId');
  if (showContentId) {
    var contentElement = goog.dom.getElement(showContentId);
    var previouslySelectedTabs = document.querySelectorAll('.' + this.tabSelectedClass_);
    for (var tab of previouslySelectedTabs) {
      goog.dom.classlist.remove(tab, this.tabSelectedClass_);
    }
    goog.dom.classlist.add(contentElement, this.tabSelectedClass_);
  }
};

/**
 * Insert characters from the dialog.
 * @param key The dialog button which was pressed.
 * @private
 */
InsertFromMenuAction.prototype.charPickerDialogOnSelect_ = function (key) {
  // DIALOG INSERT GRID
  if (key === 'ok') {
    var dialogInsertChars = window.charsToBeInserted;
    if (dialogInsertChars) {
      this.insertCharacters_(dialogInsertChars);
    }
  }
};

/**
 * Display the dialog.
 */
InsertFromMenuAction.prototype.displayDialog_ = function () {
  window.charsToBeInserted = [];
  window.charsToBeInsertedTitles = {};
  // if dialog has not been opened yet, load it
  if(!this.foundByNameList_) {
    this.createCharPickerDialog_();
  } else {
    this.refreshCharPickerDialog_();
  }
  this.dialog_.onSelect(goog.bind(this.charPickerDialogOnSelect_, this));
  this.dialog_.show();
};

/**
 * Refresh the dialog.
 * @private
 */
InsertFromMenuAction.prototype.refreshCharPickerDialog_ = function () {
  // if dialog has been populated already just reset the textboxes
  this.readOnlyInput_.value = '';
  this.setLastSearchAsPlaceholder_();
  this.removeWarningFromLastSearch_();
  this.resetHexInput_();
};

/**
 * @private
 */
InsertFromMenuAction.prototype.setLastSearchAsPlaceholder_ = function () {
  var dialogElement = this.dialog_.getElement();
  var searchbox = dialogElement.querySelector('#searchName');
  searchbox.value = '';
  var lastCharacterSearch = getFromLocalStorage(this.lastCharacterSearchItemName_);
  if(lastCharacterSearch !== null){
    searchbox.setAttribute("placeholder", lastCharacterSearch);
  }
};

/**
 * @private
 */
InsertFromMenuAction.prototype.removeWarningFromLastSearch_ = function () {
  // Warning was shown for the last search so remove it.
  var warningElement = this.dialog_.getElement().querySelector('.smallSpin');
  if (warningElement) {
    goog.dom.removeNode(warningElement);
  }
};

/**
 * Reset value in the hex input box (in "by categories" view)
 * @private
 */
InsertFromMenuAction.prototype.resetHexInput_ = function () {
  if (this.charPickerIframe_) {
    var iframeContent = this.charPickerIframe_.contentWindow || this.charPickerIframe_.contentDocument;
    if (iframeContent.document) {
      iframeContent = iframeContent.document;
      // The input is missing while the iframe is still loading (about:blank); nothing to reset then.
      var hexInput = iframeContent.querySelector('.goog-char-picker-input-box');
      if (hexInput) {
        hexInput.value = '';
      }
    } else {
      console.warn('Failed to get iframe contents.');
    }
  }
};

/**
 * Callback when the search by name results come.
 * @param charSearchSpinner
 * @param absPosChild
 * @param e
 * @private
 */
InsertFromMenuAction.prototype.afterSearchByName_ = function(charSearchSpinner, absPosChild, e) {
  var results = e.target.getResponseJson();
  charSearchSpinner.hide();
  if (results.length === 0) {
    absPosChild.textContent = tr(msgs.NO_RESULTS_FOUND_);
    announceCharPickerStatus(tr(msgs.NO_RESULTS_FOUND_));
    try {
      localStorage.removeItem(this.lastCharacterSearchItemName_);
    } catch (e) {
      console.warn(e);
    }
  } else {
    this.refreshSymbols_(results);
    announceCharPickerStatus(tr(msgs.CHARACTERS_FOUND_).replace('{$COUNT}', results.length));
    try {
      localStorage.setItem(this.lastCharacterSearchItemName_, this.nameInput_.value);
    } catch (e) {
      console.warn(e);
    }
  }
};

/**
 * Remove the "find by name" results. If one of them has the focus, move it to the search input,
 * otherwise the focus would be lost outside the dialog.
 * @private
 */
InsertFromMenuAction.prototype.clearResults_ = function () {
  if (this.foundByNameList_.contains(document.activeElement)) {
    this.nameInput_.focus();
  }
  goog.dom.removeChildren(this.foundByNameList_);
};

/**
 * Add symbol elements to the "find by name" results container.
 * @param {Array<{code: string, name: string}>} results The search results, best match first.
 */
InsertFromMenuAction.prototype.refreshSymbols_ = function (results) {
  this.clearResults_();
  var row = goog.dom.createDom('div', { role: 'row', style: 'display: contents' });
  this.foundByNameList_.appendChild(row);
  for (var i = 0; i < results.length; i++) {
    this.renderSymbolCard_(row, results[i].code, results[i].name);
  }
  this.updateResultRows_();
  this.foundByNameNavigation_.refresh();
};

/** @private */
InsertFromMenuAction.prototype.updateResultRows_ = function () {
  var buttons = Array.prototype.slice.call(this.foundByNameList_.getElementsByClassName('characterListSymbol'));
  if (!buttons.length || !this.foundByNameList_.clientWidth) {
    return;
  }
  var rows = [];
  buttons.forEach(function (button) {
    var top = button.getBoundingClientRect().top;
    if (!rows.length || rows[rows.length - 1].top !== top) {
      rows.push({ top: top, cells: [] });
    }
    rows[rows.length - 1].cells.push(button.parentElement);
  });
  var currentRows = this.foundByNameList_.children;
  if (rows.length === currentRows.length && rows.every(function (row, index) {
    return row.cells.every(function (cell) { return cell.parentElement === currentRows[index]; });
  })) {
    return;
  }
  var focused = document.activeElement;
  var restoreFocus = buttons.indexOf(focused) !== -1;
  var fragment = document.createDocumentFragment();
  rows.forEach(function (row) {
    var rowElement = goog.dom.createDom('div', { role: 'row', style: 'display: contents' });
    row.cells.forEach(function (cell) { rowElement.appendChild(cell); });
    fragment.appendChild(rowElement);
  });
  goog.dom.removeChildren(this.foundByNameList_);
  this.foundByNameList_.appendChild(fragment);
  if (restoreFocus) {
    focused.focus();
  }
};

/**
 * @param {HTMLElement} container
 * @param {string} code
 * @param {string} charName
 * @return {Element}
 * @private
 */
InsertFromMenuAction.prototype.renderSymbolCard_ = function (container, code, charName) {
  var symbolName = this.formatCharName_(charName);
  var cell = goog.dom.createDom('div', { role: 'gridcell', style: 'display: inline-block; vertical-align: top' });
  cell.appendChild(goog.dom.createDom('button', {
      className: 'characterListSymbol',
      type: 'button',
      'aria-label': symbolName + ', U+' + code.toUpperCase(),
      'data-symbol-name': symbolName,
      'data-symbol-hexcode': code
    },
    String.fromCodePoint(parseInt(code, 16))
  ));
  container.appendChild(cell);
};

/**
 * Translated names keep their own capitalization (e.g. German nouns), so only English names are capitalized.
 * @param {string} charName The character name received from the server.
 * @returns {string} The character name to display.
 * @private
 */
InsertFromMenuAction.prototype.formatCharName_ = function (charName) {
  var language = sync.api.Translation.getLanguage();
  return !language || language.indexOf('en') === 0 ? this.capitalizeWords_(charName) : charName;
};

/**
 * Capitalize the words in the character description.
 * @param {string} text The original character description.
 * @returns {string} Character description with capitalized words.
 */
InsertFromMenuAction.prototype.capitalizeWords_ = function (text) {
  var splitText = text.toLowerCase().split(' ');
  var splitTextCapitalized = [];
  for(var part of splitText) {
    splitTextCapitalized.push(part.substr(0, 1).toUpperCase() + part.substring(1));
  }
  return splitTextCapitalized.join(' ');
};

/**
 * Find character by name handling.
 * @private
 */
goog.require('goog.net.XhrIo');
InsertFromMenuAction.prototype.findCharByName_ = function () {
  var name = this.nameInput_.value;
  // clear placeholder if set, last search is no longer relevant.
  var searchBox = this.dialog_.getElement().querySelector('#searchName');
  searchBox.removeAttribute('placeholder');
  // clear boxes to get ready for results
  this.clearResults_();
  goog.dom.removeChildren(document.getElementById("previewCharacterDetails"));

  if(name.length !== 0) {
    var absPosChild = goog.dom.createDom('div', {
      className: 'smallSpin',
      style: 'text-align:center; width: 100%; left: 0;'
    });
    this.foundByNameList_.appendChild(absPosChild);
    var charSearchSpinner = new sync.view.Spinner(absPosChild, 1, 'iframeSpinner');
    charSearchSpinner.show();

    var url = "../plugins-dispatcher/charpicker-plugin?q=" + encodeURIComponent(name);
    goog.net.XhrIo.send(url, goog.bind(this.afterSearchByName_, this, charSearchSpinner, absPosChild), "GET");
  }
};

/**
 * Creates a the dialog if not already created and returns it.
 */
InsertFromMenuAction.prototype.getDialog = function() {
  if(!this.dialog_) {
    this.dialog_ = workspace.createDialog();
    this.dialog_.setTitle(tr(msgs.INSERT_SPECIAL_CHARACTERS_));
    this.dialog_.setPreferredSize(420, 600);
    this.dialog_.setResizable(true);
  }

  return this.dialog_;
};

/** @override */
InsertFromMenuAction.prototype.dispose = function() {
  this.foundByNameResizeObserver_ && this.foundByNameResizeObserver_.disconnect();
  this.dialog_ && this.dialog_.dispose();
  this.csmenu_ && this.csmenu_.dispose();
};

// Execute query immediately when user presses enter in the input, prevent dialog from closing.
InsertFromMenuAction.prototype.findCharOnEnter_ = function (e) {
  if(e.keyCode === 13) {
    e.preventDefault();
    clearTimeout(this.timeoutFunction_);
    this.findCharByName_();
  }
};

// Execute query after delay on input.
InsertFromMenuAction.prototype.findCharAfterInput_ = function () {
  clearTimeout(this.timeoutFunction_);
  this.timeoutFunction_ = setTimeout(goog.bind(this.findCharByName_, this), 500);
};

/**
 * Get the url for the charpicker iframe.
 * @returns {string} The charpicker iframe URL.
 */
InsertFromMenuAction.prototype.getIframeUrl_ = function () {
  var iframeUrl = '../plugin-resources/' + this.pluginResourcesFolder_ + '/charpicker.html';
  var removeCategories = this.getCategoriesToRemove();
  if (removeCategories) {
    iframeUrl += '?remove-categories=' + encodeURIComponent(removeCategories);
  }
  return iframeUrl;
};

InsertFromMenuAction.prototype.getLargeIcon = function () {
  return sync.util.computeHdpiIcon('../plugin-resources/' + this.pluginResourcesFolder_ + '/InsertFromCharactersMap24.png');
};
