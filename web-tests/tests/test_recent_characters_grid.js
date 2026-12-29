describe('Recent characters menu', function () {
  var utils = charpickerTestUtils;
  var keys = utils.KeyCodes;

  var EURO = '€';
  var STORAGE_ITEMS = [usedCharsItemName, usedCharsItemTitles, recentCharsItemName];

  var clock;
  var style;
  var toolbarButton;
  var savedStorage;
  var displayDialog;
  var insertCharacters;
  var menu;

  before(function () {
    utils.addMissingTranslations();
  });

  beforeEach(function () {
    // Start from the current time: the menu refuses to show "just after" it was hidden,
    // which is how a clock starting at 0 looks to it.
    clock = sinon.useFakeTimers(Date.now());
    // 7 characters on a row, as in the plugin's stylesheet.
    style = utils.addStyles(
      '#simplePickerGrid { width: 231px; line-height: 0; }' +
      '#simplePickerGrid .char-select-button { display: inline-block; width: 32px; height: 32px; }');
    toolbarButton = utils.addToolbarButton();

    // Show the 21 default characters, whatever was used before in this browser.
    savedStorage = {};
    STORAGE_ITEMS.forEach(function (item) {
      savedStorage[item] = localStorage.getItem(item);
      localStorage.removeItem(item);
    });
    localStorage.setItem(usedCharsItemName, JSON.stringify(defaultRecentCharacters));

    displayDialog = sinon.stub();
    insertCharacters = sinon.stub();
    menu = new RecentCharactersGrid(displayDialog, insertCharacters);
  });

  afterEach(function () {
    menu.dispose();
    toolbarButton.remove();
    style.remove();
    STORAGE_ITEMS.forEach(function (item) {
      if (savedStorage[item] === null) {
        localStorage.removeItem(item);
      } else {
        localStorage.setItem(item, savedStorage[item]);
      }
    });
    clock.restore();
  });

  function grid() {
    return menu.getElement().querySelector('#simplePickerGrid');
  }

  function cells() {
    return Array.prototype.slice.call(grid().children);
  }

  function focusedIndex() {
    return cells().indexOf(document.activeElement);
  }

  function show() {
    menu.showRecentGrid();
    utils.settleFocus();
    return cells();
  }

  describe('markup', function () {
    it('should tell screen readers that the toolbar button opens a menu', function () {
      expect(toolbarButton.getAttribute('aria-haspopup')).to.equal('menu');
      expect(toolbarButton.getAttribute('aria-expanded')).to.equal('false');
      show();
      expect(toolbarButton.getAttribute('aria-expanded')).to.equal('true');
      menu.hide();
      expect(toolbarButton.getAttribute('aria-expanded')).to.equal('false');
    });

    it('should present the characters as named menu items', function () {
      var characters = show();
      expect(characters.length).to.equal(defaultRecentCharacters.length);
      expect(characters[0].textContent).to.equal(EURO);
      expect(characters[0].getAttribute('role')).to.equal('menuitem');
      expect(characters[0].getAttribute('aria-label')).to.equal('Euro Sign (U+20AC)');
      expect(characters[0].getAttribute('title')).to.equal('Euro Sign (U+20AC)');
    });

    it('should lay the characters out on 7 columns', function () {
      var characters = show();
      expect(characters[6].offsetTop).to.equal(characters[0].offsetTop);
      expect(characters[7].offsetTop).to.be.above(characters[0].offsetTop);
    });
  });

  describe('focus', function () {
    it('should focus the first character when the menu is shown', function () {
      var characters = show();
      expect(menu.isVisible()).to.equal(true);
      expect(document.activeElement).to.equal(characters[0]);
    });

    it('should have a single tab stop, on the focused character', function () {
      var characters = show();
      utils.pressKeyOnFocused(keys.RIGHT);
      var tabStops = characters.filter(function (cell) { return cell.tabIndex === 0; });
      expect(tabStops).to.eql([characters[1]]);
    });
  });

  describe('keyboard', function () {
    it('should move between the characters with the arrow keys', function () {
      show();
      utils.pressKeyOnFocused(keys.RIGHT);
      expect(focusedIndex()).to.equal(1);
      utils.pressKeyOnFocused(keys.DOWN);
      expect(focusedIndex()).to.equal(8);
      utils.pressKeyOnFocused(keys.LEFT);
      expect(focusedIndex()).to.equal(7);
      utils.pressKeyOnFocused(keys.UP);
      expect(focusedIndex()).to.equal(0);
    });

    it('should stay on the first character at the start of the grid', function () {
      show();
      utils.pressKeyOnFocused(keys.LEFT);
      expect(focusedIndex()).to.equal(0);
      utils.pressKeyOnFocused(keys.UP);
      expect(focusedIndex()).to.equal(0);
    });

    it('should move to the ends of the row and of the grid with Home and End', function () {
      show();
      utils.pressKeyOnFocused(keys.DOWN);
      utils.pressKeyOnFocused(keys.END);
      expect(focusedIndex()).to.equal(13);
      utils.pressKeyOnFocused(keys.HOME);
      expect(focusedIndex()).to.equal(7);
      utils.pressKeyOnFocused(keys.END, { ctrlKey: true });
      expect(focusedIndex()).to.equal(20);
      utils.pressKeyOnFocused(keys.HOME, { ctrlKey: true });
      expect(focusedIndex()).to.equal(0);
    });

    it('should cancel the keys it handles', function () {
      show();
      expect(utils.pressKeyOnFocused(keys.RIGHT).defaultPrevented).to.equal(true);
      expect(utils.pressKeyOnFocused(keys.A).defaultPrevented).to.equal(false);
    });

    it('should leave modified shortcuts to the browser', function () {
      show();
      [
        { key: keys.LEFT, modifiers: { altKey: true } },
        { key: keys.RIGHT, modifiers: { ctrlKey: true } },
        { key: keys.DOWN, modifiers: { shiftKey: true } },
        { key: keys.ENTER, modifiers: { metaKey: true } },
        { key: keys.HOME, modifiers: { ctrlKey: true, shiftKey: true } },
        { key: keys.TAB, modifiers: { ctrlKey: true } }
      ].forEach(function (shortcut) {
        var event = utils.pressKeyOnFocused(shortcut.key, shortcut.modifiers);
        expect(event.defaultPrevented).to.equal(false);
        expect(focusedIndex()).to.equal(0);
        expect(menu.isVisible()).to.equal(true);
      });
      sinon.assert.notCalled(insertCharacters);
    });

    it('should leave modified shortcuts on More symbols to the browser', function () {
      show();
      menu.getKeyEventTarget().focus();
      menu.setHighlightedIndex(0);
      [
        { key: keys.UP, modifiers: { altKey: true } },
        { key: keys.ESC, modifiers: { ctrlKey: true } },
        { key: keys.TAB, modifiers: { ctrlKey: true } }
      ].forEach(function (shortcut) {
        var event = utils.pressKeyOnFocused(shortcut.key, shortcut.modifiers);
        expect(event.defaultPrevented).to.equal(false);
        expect(document.activeElement).to.equal(menu.getKeyEventTarget());
        expect(menu.isVisible()).to.equal(true);
      });
    });

    it('should move from the last row to "More symbols" with the down arrow', function () {
      show();
      utils.pressKeyOnFocused(keys.DOWN);
      utils.pressKeyOnFocused(keys.DOWN);
      expect(focusedIndex()).to.equal(14);
      utils.pressKeyOnFocused(keys.DOWN);

      expect(document.activeElement).to.equal(menu.getKeyEventTarget());
      expect(menu.getHighlightedIndex()).to.equal(0);
    });

    it('should come back from "More symbols" to the column it left from', function () {
      show();
      utils.pressKeyOnFocused(keys.RIGHT);
      utils.pressKeyOnFocused(keys.RIGHT);
      utils.pressKeyOnFocused(keys.DOWN);
      utils.pressKeyOnFocused(keys.DOWN);
      utils.pressKeyOnFocused(keys.DOWN);
      expect(focusedIndex()).to.equal(-1);

      // The menu receives the keys pressed on "More symbols".
      var handled = menu.handleKeyEventInternal({ keyCode: keys.UP, target: menu.getKeyEventTarget() });
      utils.settleFocus();

      expect(handled).to.equal(true);
      expect(focusedIndex()).to.equal(16);
      expect(menu.getHighlightedIndex()).to.equal(-1);
    });

    it('should insert the focused character with Enter and close the menu', function () {
      show();
      var event = utils.pressKeyOnFocused(keys.ENTER);

      sinon.assert.calledOnce(insertCharacters);
      expect(insertCharacters.firstCall.args[0]).to.eql([EURO]);
      expect(event.defaultPrevented).to.equal(true);
      expect(menu.isVisible()).to.equal(false);
      expect(toolbarButton.getAttribute('aria-expanded')).to.equal('false');
    });

    it('should insert the focused character with Space', function () {
      var characters = show();
      utils.pressKeyOnFocused(keys.RIGHT);
      utils.pressKeyOnFocused(keys.SPACE);

      sinon.assert.calledOnce(insertCharacters);
      expect(insertCharacters.firstCall.args[0]).to.eql([characters[1].textContent]);
      expect(menu.isVisible()).to.equal(false);
    });

    it('should announce the inserted character to screen readers', function () {
      show();
      utils.pressKeyOnFocused(keys.ENTER);
      clock.tick(100);

      var status = document.body.querySelector('[role="status"].charp-visually-hidden');
      expect(status).to.not.equal(null);
      expect(status.getAttribute('aria-live')).to.equal('polite');
      expect(status.textContent).to.equal(tr(msgs.CHARACTER_ADDED_).replace('{$NAME}', 'Euro Sign'));
    });

    it('should close the menu with Escape and give the focus back', function () {
      toolbarButton.focus();
      show();
      var event = utils.pressKeyOnFocused(keys.ESC);

      expect(event.defaultPrevented).to.equal(true);
      expect(menu.isVisible()).to.equal(false);
      expect(document.activeElement).to.equal(toolbarButton);
      sinon.assert.notCalled(insertCharacters);
    });

    [false, true].forEach(function (shiftKey) {
      it('should allow ' + (shiftKey ? 'Shift+Tab' : 'Tab') + ' to leave the grid', function () {
        toolbarButton.focus();
        show();
        var event = utils.pressKeyOnFocused(keys.TAB, { shiftKey: shiftKey });

        expect(menu.isVisible()).to.equal(false);
        expect(document.activeElement).to.equal(toolbarButton);
        expect(event.defaultPrevented).to.equal(false);
      });

      it('should allow ' + (shiftKey ? 'Shift+Tab' : 'Tab') + ' to leave More symbols', function () {
        toolbarButton.focus();
        show();
        menu.getKeyEventTarget().focus();
        menu.setHighlightedIndex(0);
        var event = utils.pressKeyOnFocused(keys.TAB, { shiftKey: shiftKey });

        expect(menu.isVisible()).to.equal(false);
        expect(document.activeElement).to.equal(toolbarButton);
        expect(event.defaultPrevented).to.equal(false);
      });
    });

    it('should close the menu with Escape pressed on "More symbols"', function () {
      toolbarButton.focus();
      show();
      var handled = menu.handleKeyEventInternal({ keyCode: keys.ESC, target: menu.getKeyEventTarget() });

      expect(handled).to.equal(true);
      expect(menu.isVisible()).to.equal(false);
      expect(document.activeElement).to.equal(toolbarButton);
    });
  });

  describe('mouse', function () {
    it('should insert the clicked character and keep the menu open', function () {
      var characters = show();
      characters[2].click();

      sinon.assert.calledOnce(insertCharacters);
      expect(insertCharacters.firstCall.args[0]).to.eql([characters[2].textContent]);
      expect(menu.isVisible()).to.equal(true);
    });
  });
});
