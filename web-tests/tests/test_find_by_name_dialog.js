describe('Find by name results', function () {
  var utils = CharpickerTestUtils;
  var keys = utils.KeyCodes;

  var EURO = '€';
  var POUND = '£';
  var RESULTS = [
    { code: '20ac', name: 'EURO SIGN' },
    { code: 'a3', name: 'POUND SIGN' },
    { code: 'a5', name: 'YEN SIGN' },
    { code: 'a2', name: 'CENT SIGN' },
    { code: 'a9', name: 'COPYRIGHT SIGN' }
  ];

  var clock;
  var style;
  var dialogContainer;
  var action;
  var list;
  var selectedCharsInput;
  var removeButton;
  var status;

  before(function () {
    utils.addMissingTranslations();
  });

  beforeEach(function () {
    clock = sinon.useFakeTimers(Date.now());
    // 3 results on a row.
    style = utils.addStyles(
      '#foundByNameList { width: 150px; line-height: 0; }' +
      '#foundByNameList .characterListSymbol { display: inline-block; box-sizing: border-box; width: 50px; height: 50px; }');

    // A stand-in for the dialog of Web Author: the content is built into its element.
    dialogContainer = document.createElement('div');
    var dialogElement = document.createElement('div');
    dialogContainer.appendChild(dialogElement);
    document.body.appendChild(dialogContainer);

    action = new InsertFromMenuAction({});
    sinon.stub(action, 'getDialog').returns({
      getElement: function () { return dialogElement; }
    });
    // The "by categories" tab loads an iframe, which is not needed here.
    sinon.stub(action, 'isCategoriesTabEnabled').returns(false);

    window.charsToBeInserted = [];
    window.charsToBeInsertedTitles = {};
    action.createCharPickerDialog_();

    list = document.getElementById('foundByNameList');
    selectedCharsInput = document.getElementById(readOnlyInputId);
    removeButton = document.getElementById('removeLastChar');
    status = document.getElementById(charPickerStatusId);
  });

  afterEach(function () {
    action.dispose();
    dialogContainer.remove();
    style.remove();
    clock.restore();
  });

  function cells() {
    return Array.prototype.slice.call(list.getElementsByClassName('characterListSymbol'));
  }

  function showResults() {
    action.refreshSymbols_(RESULTS);
    return cells();
  }

  function search(results) {
    action.afterSearchByName_(
      { hide: function () {} },
      document.createElement('div'),
      { target: { getResponseJson: function () { return results; } } });
  }

  /** @return {string} The text announced to screen readers. */
  function announced() {
    clock.tick(100);
    return status.textContent;
  }

  function addedMessage(name, selected) {
    return tr(msgs.CHARACTER_ADDED_).replace('{$NAME}', name) + '. ' + tr(msgs.SELECTED_CHARACTERS_) + ' ' + selected;
  }

  function removedMessage(name, selected) {
    return tr(msgs.CHARACTER_REMOVED_).replace('{$NAME}', name) + '. ' + tr(msgs.SELECTED_CHARACTERS_) + ' ' + selected;
  }

  describe('markup', function () {
    it('should present the results as a named grid with instructions', function () {
      expect(list.getAttribute('role')).to.equal('grid');
      expect(list.getAttribute('aria-label')).to.equal(tr(msgs.SEARCH_RESULTS_));
      expect(document.getElementById(list.getAttribute('aria-describedby')).textContent)
        .to.equal(tr(msgs.SEARCH_RESULTS_INSTRUCTIONS_));
      // The results are the tab stop, not the list.
      expect(list.hasAttribute('tabindex')).to.equal(false);
    });

    it('should present each result as a button inside a grid cell and row', function () {
      var results = showResults();
      expect(results.length).to.equal(RESULTS.length);
      expect(results[0].tagName).to.equal('BUTTON');
      expect(results[0].type).to.equal('button');
      expect(results[0].parentElement.getAttribute('role')).to.equal('gridcell');
      expect(results[0].parentElement.parentElement.getAttribute('role')).to.equal('row');
      expect(list.querySelectorAll('[role="row"]').length).to.equal(2);
      expect(results[3].parentElement.parentElement).to.not.equal(results[0].parentElement.parentElement);
      expect(results[0].textContent).to.equal(EURO);
      expect(results[0].getAttribute('aria-label')).to.equal(action.formatCharName_('EURO SIGN') + ', U+20AC');
      expect(results[1].getAttribute('aria-label')).to.equal(action.formatCharName_('POUND SIGN') + ', U+A3');
    });

    it('should make the first result the only tab stop', function () {
      var results = showResults();
      expect(results[0].tabIndex).to.equal(0);
      results.slice(1).forEach(function (result) {
        expect(result.tabIndex).to.equal(-1);
      });
    });

    it('should regroup rows after the grid changes width without losing focus', function () {
      var results = showResults();
      utils.focus(results[4]);
      list.style.width = '100px';
      action.updateResultRows_();

      expect(list.querySelectorAll('[role="row"]').length).to.equal(3);
      expect(results[2].parentElement.parentElement).to.not.equal(results[0].parentElement.parentElement);
      expect(document.activeElement).to.equal(results[4]);
      utils.pressKeyOnFocused(keys.UP);
      expect(document.activeElement).to.equal(results[2]);
    });

    it('should have a status region for screen readers', function () {
      expect(status.getAttribute('role')).to.equal('status');
      expect(status.getAttribute('aria-live')).to.equal('polite');
      expect(status.textContent).to.equal('');
    });
  });

  describe('search', function () {
    it('should announce the number of characters found', function () {
      search(RESULTS);
      expect(cells().length).to.equal(RESULTS.length);
      expect(announced()).to.equal(tr(msgs.CHARACTERS_FOUND_).replace('{$COUNT}', RESULTS.length));
    });

    it('should announce that nothing was found', function () {
      search([]);
      expect(cells().length).to.equal(0);
      expect(announced()).to.equal(tr(msgs.NO_RESULTS_FOUND_));
    });

    it('should announce the same message again for a repeated search', function () {
      search(RESULTS);
      var message = announced();
      search(RESULTS);
      // Emptied first, otherwise screen readers stay silent when the text does not change.
      expect(status.textContent).to.equal('');
      expect(announced()).to.equal(message);
    });

    it('should move the focus to the search input when a pending search removes the focused result', function () {
      var dialogElement = action.getDialog().getElement();
      action.dialog_ = { getElement: function () { return dialogElement; }, dispose: function () {} };
      var send = sinon.stub(goog.net.XhrIo, 'send');
      try {
        var results = showResults();
        var nameInput = document.getElementById('searchName');
        nameInput.value = 'pound';
        nameInput.dispatchEvent(new Event('input', { bubbles: true }));
        // The user reaches the old results before the search starts.
        utils.focus(results[0]);
        clock.tick(500);

        sinon.assert.calledOnce(send);
        expect(cells().length).to.equal(0);
        expect(document.activeElement).to.equal(nameInput);
      } finally {
        send.restore();
      }
    });

    it('should move the focus to the search input when late results replace the focused result', function () {
      utils.focus(showResults()[1]);
      search(RESULTS.slice(0, 2));

      expect(cells().length).to.equal(2);
      expect(document.activeElement).to.equal(document.getElementById('searchName'));
    });

    it('should not take the focus from outside the results when they are replaced', function () {
      showResults();
      utils.focus(removeButton);
      search(RESULTS);
      expect(document.activeElement).to.equal(removeButton);
    });
  });

  describe('keyboard', function () {
    it('should move between the results with the arrow keys', function () {
      var results = showResults();
      utils.focus(results[0]);
      utils.pressKeyOnFocused(keys.RIGHT);
      expect(document.activeElement).to.equal(results[1]);
      utils.pressKeyOnFocused(keys.DOWN);
      expect(document.activeElement).to.equal(results[4]);
      utils.pressKeyOnFocused(keys.HOME);
      expect(document.activeElement).to.equal(results[3]);
      expect(results[3].tabIndex).to.equal(0);
      expect(results[0].tabIndex).to.equal(-1);
    });

    it('should show the details of the focused result', function () {
      var results = showResults();
      utils.focus(results[1]);
      expect(document.getElementById('previewSymbol').textContent).to.equal(POUND);
      expect(document.getElementById('previewSymbolName').textContent)
        .to.contain(action.formatCharName_('POUND SIGN'));
    });

    it('should add the focused result with Enter and keep the focus on it', function () {
      var results = showResults();
      utils.focus(results[0]);
      var event = utils.pressKeyOnFocused(keys.ENTER);

      expect(window.charsToBeInserted).to.eql([EURO]);
      expect(selectedCharsInput.value).to.equal(EURO);
      expect(document.activeElement).to.equal(results[0]);
      // Enter must not reach the dialog, which would trigger its default button.
      expect(event.defaultPrevented).to.equal(true);
      expect(announced()).to.equal(addedMessage(action.formatCharName_('EURO SIGN'), EURO));
    });

    it('should add the focused result with Space', function () {
      var results = showResults();
      utils.focus(results[0]);
      utils.pressKeyOnFocused(keys.ENTER);
      utils.pressKeyOnFocused(keys.RIGHT);
      utils.pressKeyOnFocused(keys.SPACE);

      expect(window.charsToBeInserted).to.eql([EURO, POUND]);
      expect(selectedCharsInput.value).to.equal(EURO + POUND);
      expect(document.activeElement).to.equal(results[1]);
      expect(announced()).to.equal(addedMessage(action.formatCharName_('POUND SIGN'), EURO + POUND));
    });

    it('should add the same character more than once', function () {
      var results = showResults();
      utils.focus(results[0]);
      utils.pressKeyOnFocused(keys.ENTER);
      utils.pressKeyOnFocused(keys.ENTER);

      expect(window.charsToBeInserted).to.eql([EURO, EURO]);
      expect(selectedCharsInput.value).to.equal(EURO + EURO);
      expect(document.activeElement).to.equal(results[0]);
    });

    it('should remember the name of an added character', function () {
      var results = showResults();
      utils.focus(results[0]);
      utils.pressKeyOnFocused(keys.ENTER);
      expect(window.charsToBeInsertedTitles['\'' + EURO + '\'']).to.equal(action.formatCharName_('EURO SIGN'));
    });
  });

  describe('mouse', function () {
    it('should add the clicked result and move the focus to the selected characters', function () {
      var results = showResults();
      results[1].click();

      expect(window.charsToBeInserted).to.eql([POUND]);
      expect(selectedCharsInput.value).to.equal(POUND);
      expect(document.activeElement).to.equal(selectedCharsInput);
      // The focused input is read by screen readers, a second announcement would repeat it.
      expect(announced()).to.equal('');
    });
  });

  describe('remove last character', function () {
    it('should remove the last character, announce it and keep the focus on the button', function () {
      var results = showResults();
      utils.focus(results[0]);
      utils.pressKeyOnFocused(keys.ENTER);
      utils.pressKeyOnFocused(keys.RIGHT);
      utils.pressKeyOnFocused(keys.ENTER);
      announced();

      utils.focus(removeButton);
      removeButton.click();

      expect(window.charsToBeInserted).to.eql([EURO]);
      expect(selectedCharsInput.value).to.equal(EURO);
      expect(document.activeElement).to.equal(removeButton);
      expect(announced()).to.equal(removedMessage(action.formatCharName_('POUND SIGN'), EURO));
    });

    it('should announce nothing when there is nothing to remove', function () {
      removeButton.click();
      expect(selectedCharsInput.value).to.equal('');
      expect(announced()).to.equal('');
    });
  });
});
