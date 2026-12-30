describe('GridKeyboardNavigation', function () {
  var utils = CharpickerTestUtils;
  var keys = utils.KeyCodes;

  var style;
  var parent;
  var container;
  var cells;
  var onActivate;
  var onFocus;
  var navigation;

  /**
   * A grid of 7 cells on 3 columns: rows of 3, 3 and 1 cells.
   *   0 1 2
   *   3 4 5
   *   6
   */
  beforeEach(function () {
    style = utils.addStyles(
      '#test-grid { width: 150px; line-height: 0; }' +
      '#test-grid .test-cell { display: inline-block; width: 50px; height: 50px; }');
    parent = document.createElement('div');
    container = document.createElement('div');
    container.id = 'test-grid';
    for (var i = 0; i < 7; i++) {
      var cell = document.createElement('div');
      cell.className = 'test-cell';
      cell.textContent = String(i);
      container.appendChild(cell);
    }
    parent.appendChild(container);
    document.body.appendChild(parent);
    cells = Array.prototype.slice.call(container.children);

    onActivate = sinon.stub();
    onFocus = sinon.stub();
    navigation = new GridKeyboardNavigation(container, 'test-cell', { onActivate: onActivate, onFocus: onFocus });
    navigation.refresh();
  });

  afterEach(function () {
    parent.remove();
    style.remove();
  });

  function tabStops() {
    return cells.filter(function (cell) { return cell.tabIndex === 0; });
  }

  function focusedIndex() {
    return cells.indexOf(document.activeElement);
  }

  it('should lay the test grid out on 3 columns', function () {
    expect(cells[2].offsetTop).to.equal(cells[0].offsetTop);
    expect(cells[3].offsetTop).to.be.above(cells[0].offsetTop);
  });

  it('should make the first cell the only tab stop', function () {
    expect(tabStops()).to.eql([cells[0]]);
    expect(cells[1].tabIndex).to.equal(-1);
  });

  it('should move the tab stop to the focused cell', function () {
    utils.focus(cells[4]);
    expect(tabStops()).to.eql([cells[4]]);
    sinon.assert.calledWith(onFocus, cells[4]);
  });

  it('should move to the next and previous cell with the right and left arrows', function () {
    utils.focus(cells[1]);
    utils.pressKeyOnFocused(keys.RIGHT);
    expect(focusedIndex()).to.equal(2);
    // Continues on the next row.
    utils.pressKeyOnFocused(keys.RIGHT);
    expect(focusedIndex()).to.equal(3);
    utils.pressKeyOnFocused(keys.LEFT);
    expect(focusedIndex()).to.equal(2);
    expect(tabStops()).to.eql([cells[2]]);
  });

  it('should stay on the first and last cell at the ends of the grid', function () {
    utils.focus(cells[0]);
    utils.pressKeyOnFocused(keys.LEFT);
    expect(focusedIndex()).to.equal(0);
    utils.pressKeyOnFocused(keys.UP);
    expect(focusedIndex()).to.equal(0);

    utils.focus(cells[6]);
    utils.pressKeyOnFocused(keys.RIGHT);
    expect(focusedIndex()).to.equal(6);
    utils.pressKeyOnFocused(keys.DOWN);
    expect(focusedIndex()).to.equal(6);
  });

  it('should move by one row with the up and down arrows', function () {
    utils.focus(cells[1]);
    utils.pressKeyOnFocused(keys.DOWN);
    expect(focusedIndex()).to.equal(4);
    utils.pressKeyOnFocused(keys.UP);
    expect(focusedIndex()).to.equal(1);
  });

  it('should move to the last cell when the row below is shorter', function () {
    utils.focus(cells[4]);
    utils.pressKeyOnFocused(keys.DOWN);
    expect(focusedIndex()).to.equal(6);
  });

  it('should leave Down on the last row to an enclosing menu', function () {
    var parentListener = sinon.stub();
    parent.addEventListener('keydown', parentListener);
    utils.focus(cells[6]);

    expect(utils.pressKeyOnFocused(keys.DOWN).defaultPrevented).to.equal(false);
    sinon.assert.calledOnce(parentListener);
    expect(focusedIndex()).to.equal(6);
  });

  it('should move to the ends of the row with Home and End', function () {
    utils.focus(cells[4]);
    utils.pressKeyOnFocused(keys.HOME);
    expect(focusedIndex()).to.equal(3);
    utils.pressKeyOnFocused(keys.END);
    expect(focusedIndex()).to.equal(5);
  });

  it('should move to the ends of the grid with Ctrl+Home and Ctrl+End', function () {
    utils.focus(cells[4]);
    expect(utils.pressKeyOnFocused(keys.END, { ctrlKey: true }).defaultPrevented).to.equal(true);
    expect(focusedIndex()).to.equal(6);
    expect(utils.pressKeyOnFocused(keys.HOME, { ctrlKey: true }).defaultPrevented).to.equal(true);
    expect(focusedIndex()).to.equal(0);
  });

  it('should leave other modified shortcuts alone', function () {
    var parentListener = sinon.stub();
    parent.addEventListener('keydown', parentListener);
    utils.focus(cells[4]);
    [
      { key: keys.RIGHT, modifiers: { ctrlKey: true } },
      { key: keys.ENTER, modifiers: { ctrlKey: true } },
      { key: keys.SPACE, modifiers: { ctrlKey: true } },
      { key: keys.HOME, modifiers: { ctrlKey: true, shiftKey: true } },
      { key: keys.END, modifiers: { ctrlKey: true, altKey: true } },
      { key: keys.LEFT, modifiers: { metaKey: true } }
    ].forEach(function (shortcut) {
      expect(utils.pressKeyOnFocused(shortcut.key, shortcut.modifiers).defaultPrevented).to.equal(false);
      expect(focusedIndex()).to.equal(4);
    });
    sinon.assert.callCount(parentListener, 6);
    sinon.assert.notCalled(onActivate);
  });

  it('should swap the left and right arrows in a right-to-left grid', function () {
    container.style.direction = 'rtl';
    utils.focus(cells[1]);
    utils.pressKeyOnFocused(keys.LEFT);
    expect(focusedIndex()).to.equal(2);
    utils.pressKeyOnFocused(keys.RIGHT);
    expect(focusedIndex()).to.equal(1);
  });

  it('should activate the focused cell with Enter and Space', function () {
    utils.focus(cells[3]);
    utils.pressKeyOnFocused(keys.ENTER);
    utils.pressKeyOnFocused(keys.SPACE);
    sinon.assert.calledTwice(onActivate);
    sinon.assert.alwaysCalledWith(onActivate, cells[3]);
    expect(focusedIndex()).to.equal(3);
  });

  it('should cancel the keys it handles and keep them away from the ancestors', function () {
    var parentListener = sinon.stub();
    parent.addEventListener('keydown', parentListener);
    utils.focus(cells[0]);

    // Enter would trigger the default button of a dialog, the arrows would scroll.
    expect(utils.pressKeyOnFocused(keys.ENTER).defaultPrevented).to.equal(true);
    expect(utils.pressKeyOnFocused(keys.RIGHT).defaultPrevented).to.equal(true);
    // Also when the focus cannot move further.
    utils.focus(cells[0]);
    expect(utils.pressKeyOnFocused(keys.LEFT).defaultPrevented).to.equal(true);
    sinon.assert.notCalled(parentListener);
  });

  it('should leave the other keys alone', function () {
    var parentListener = sinon.stub();
    parent.addEventListener('keydown', parentListener);
    utils.focus(cells[1]);

    expect(utils.pressKeyOnFocused(keys.A).defaultPrevented).to.equal(false);
    expect(utils.pressKeyOnFocused(keys.TAB).defaultPrevented).to.equal(false);
    expect(utils.pressKeyOnFocused(keys.ESC).defaultPrevented).to.equal(false);
    // Shift+arrow is not a navigation key.
    expect(utils.pressKeyOnFocused(keys.RIGHT, { shiftKey: true }).defaultPrevented).to.equal(false);
    expect(focusedIndex()).to.equal(1);
    sinon.assert.callCount(parentListener, 4);
    sinon.assert.notCalled(onActivate);
  });

  it('should ignore keys pressed outside the cells', function () {
    expect(utils.pressKey(container, keys.ENTER).defaultPrevented).to.equal(false);
    sinon.assert.notCalled(onActivate);
  });

  it('should make the first cell the tab stop again after the cells are replaced', function () {
    utils.focus(cells[5]);
    container.textContent = '';
    for (var i = 0; i < 2; i++) {
      var cell = document.createElement('div');
      cell.className = 'test-cell';
      container.appendChild(cell);
    }
    navigation.refresh();
    expect(container.children[0].tabIndex).to.equal(0);
    expect(container.children[1].tabIndex).to.equal(-1);
  });
});
