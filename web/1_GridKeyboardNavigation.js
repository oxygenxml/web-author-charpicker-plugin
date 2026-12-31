/**
 * Keyboard navigation for a grid of equally sized cells which wrap onto rows.
 *
 * The grid is a single tab stop (roving tabindex): one cell has tabindex 0, the others -1.
 * Arrow keys, Home and End move the focus between cells, Enter and Space activate the focused cell.
 */
class GridKeyboardNavigation {
  /**
   * @param {Element} container The element which contains the cells.
   * @param {string} cellClass The class name which identifies a cell.
   * @param {{
   *   onActivate: (function(Element)|undefined),
   *   onFocus: (function(Element)|undefined)
   * }} options
   *   onActivate - called when Enter or Space is pressed on a cell.
   *   onFocus - called when a cell receives the focus.
   */
  constructor(container, cellClass, options) {
    this.container_ = container;
    this.cellClass_ = cellClass;
    this.options_ = options || {};

    goog.events.listen(container, goog.events.EventType.KEYDOWN, this.handleKeyDown_.bind(this));
    goog.events.listen(container, goog.events.EventType.FOCUSIN, this.handleFocusIn_.bind(this));
  }

  /**
   * @return {Array<Element>} The cells, in document order.
   * @private
   */
  getCells_() {
    return Array.prototype.slice.call(this.container_.getElementsByClassName(this.cellClass_));
  }

  /**
   * The number of cells on a row, as currently laid out.
   * @param {Array<Element>} cells The cells.
   * @return {number} The number of columns, at least 1.
   * @private
   */
  getColumnCount_(cells) {
    var columns = 0;
    while (columns < cells.length && cells[columns].offsetTop === cells[0].offsetTop) {
      columns++;
    }
    return Math.max(columns, 1);
  }

  /**
   * Make the first cell the tab stop of the grid. Call it after the cells are replaced.
   */
  refresh() {
    var cells = this.getCells_();
    for (var i = 0; i < cells.length; i++) {
      cells[i].tabIndex = i === 0 ? 0 : -1;
    }
  }

  /**
   * Keep the tab stop on the focused cell.
   * @param {goog.events.BrowserEvent} e The focusin event.
   * @private
   */
  handleFocusIn_(e) {
    var cells = this.getCells_();
    var index = cells.indexOf(e.target);
    if (index !== -1) {
      for (var i = 0; i < cells.length; i++) {
        cells[i].tabIndex = i === index ? 0 : -1;
      }
      if (this.options_.onFocus) {
        this.options_.onFocus(cells[index]);
      }
    }
  }

  /**
   * @param {goog.events.BrowserEvent} e The keydown event.
   * @private
   */
  handleKeyDown_(e) {
    var cells = this.getCells_();
    var index = cells.indexOf(e.target);
    if (index === -1 || e.altKey || e.metaKey || e.shiftKey) {
      return;
    }
    var keyCodes = goog.events.KeyCodes;
    if (e.ctrlKey && e.keyCode !== keyCodes.HOME && e.keyCode !== keyCodes.END) {
      return;
    }
    var count = cells.length;
    var columns = this.getColumnCount_(cells);
    var rowStart = index - index % columns;
    var rowEnd = Math.min(rowStart + columns - 1, count - 1);
    var rtl = goog.style.isRightToLeft(this.container_);
    var next = index;

    switch (e.keyCode) {
      case keyCodes.RIGHT:
        next = rtl ? Math.max(index - 1, 0) : Math.min(index + 1, count - 1);
        break;
      case keyCodes.LEFT:
        next = rtl ? Math.min(index + 1, count - 1) : Math.max(index - 1, 0);
        break;
      case keyCodes.UP:
        if (index - columns >= 0) {
          next = index - columns;
        }
        break;
      case keyCodes.DOWN:
        if (index + columns < count) {
          next = index + columns;
        } else if (rowEnd < count - 1) {
          // The row below is shorter and has no cell on this column.
          next = count - 1;
        } else {
          // Nothing below in the grid, an enclosing menu may have more items.
          return;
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
        if (this.options_.onActivate) {
          this.options_.onActivate(cells[index]);
        }
        break;
      default:
        return;
    }
    // The key was handled here: do not scroll, do not trigger the default button of a dialog
    // and do not let an enclosing menu handle it.
    e.preventDefault();
    e.stopPropagation();
    if (next !== index) {
      cells[next].focus();
    }
  }
}
