// Shopping list built from recipes.
// Everything is kept in this browser's localStorage. Nothing is sent anywhere,
// so the list is only visible on the device that made it.
(function () {
  'use strict';

  var KEY = 'shoppingList.v1';
  var EXTRAS = 'extras';

  function load() {
    try {
      var data = JSON.parse(localStorage.getItem(KEY));
      if (data && Array.isArray(data.groups)) return data;
    } catch (e) { /* unreadable or blocked storage: start empty */ }
    return { groups: [] };
  }

  function save(data) {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      return false;
    }
  }

  function findGroup(data, id) {
    for (var i = 0; i < data.groups.length; i++) {
      if (data.groups[i].id === id) return data.groups[i];
    }
    return null;
  }

  function removeGroup(data, id) {
    data.groups = data.groups.filter(function (g) { return g.id !== id; });
  }

  function countLeft(data) {
    var n = 0;
    data.groups.forEach(function (g) {
      g.items.forEach(function (item) { if (!item.done) n++; });
    });
    return n;
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function updateNavCount() {
    var badge = document.querySelector('[data-list-count]');
    if (!badge) return;
    var n = countLeft(load());
    badge.textContent = n ? ' (' + n + ')' : '';
  }

  // ---- Recipe pages: "Add to shopping list" under the ingredients ----

  function ownText(li) {
    var clone = li.cloneNode(true);
    clone.querySelectorAll('ul, ol').forEach(function (nested) { nested.remove(); });
    return clone.textContent.replace(/\s+/g, ' ').trim();
  }

  function readIngredients(article) {
    var headings = article.querySelectorAll('h2, h3, h4');
    for (var i = 0; i < headings.length; i++) {
      if (!/^ingredients\b/i.test(headings[i].textContent.trim())) continue;
      var node = headings[i].nextElementSibling;
      while (node && !/^H[1-6]$/.test(node.tagName)) {
        if (node.tagName === 'UL' || node.tagName === 'OL') {
          var items = [];
          Array.prototype.forEach.call(node.children, function (li) {
            var text = ownText(li);
            if (text) items.push(text);
          });
          if (items.length) return { list: node, items: items };
        }
        node = node.nextElementSibling;
      }
    }
    return null;
  }

  function initRecipePage() {
    var article = document.querySelector('article.prose.recipes');
    if (!article) return;
    var found = readIngredients(article);
    if (!found) return;

    var id = location.pathname.replace(/\.html$/, '');
    var titleNode = document.querySelector('.title-block h1');
    var title = titleNode ? titleNode.textContent.trim() : document.title;

    var bar = el('div', 'list-bar');
    var status = el('span', 'list-bar-status');
    status.setAttribute('role', 'status');
    var button = el('button', 'list-button');
    button.type = 'button';
    var link = el('a', 'list-bar-link', 'View list');
    link.href = '/shopping-list/';
    bar.appendChild(status);
    bar.appendChild(link);
    bar.appendChild(button);
    found.list.insertAdjacentElement('afterend', bar);

    function render() {
      var onList = !!findGroup(load(), id);
      bar.classList.toggle('on-list', onList);
      status.textContent = onList ? 'On your list' : '';
      button.textContent = onList ? 'Remove' : 'Add to shopping list';
      button.classList.toggle('primary', !onList);
      link.hidden = !onList;
      updateNavCount();
    }

    button.addEventListener('click', function () {
      var data = load();
      if (findGroup(data, id)) {
        removeGroup(data, id);
      } else {
        data.groups.push({
          id: id,
          title: title,
          url: location.pathname,
          items: found.items.map(function (text) { return { text: text, done: false }; })
        });
      }
      if (!save(data)) {
        status.textContent = 'This browser is blocking saved data, so the list can\u2019t be kept.';
        return;
      }
      render();
    });

    render();
  }

  // ---- The shopping list page ----

  function initListPage() {
    var root = document.getElementById('shopping-list');
    if (!root) return;

    function render() {
      var data = load();
      root.textContent = '';

      var visible = data.groups.filter(function (g) { return g.items.length; });
      if (!visible.length) {
        var empty = el('p', 'list-empty');
        empty.appendChild(document.createTextNode('Nothing here yet. Open a '));
        var recipes = el('a', null, 'recipe');
        recipes.href = '/#recipes';
        empty.appendChild(recipes);
        empty.appendChild(document.createTextNode(' and tap \u201cAdd to shopping list\u201d, or add your own item below.'));
        root.appendChild(empty);
      }

      visible.forEach(function (group) {
        var section = el('section', 'list-group');
        var head = el('div', 'list-group-head');
        var h2 = el('h2');
        if (group.url) {
          var a = el('a', null, group.title);
          a.href = group.url;
          h2.appendChild(a);
        } else {
          h2.textContent = group.title;
        }
        var remove = el('button', 'list-text-button', 'Remove');
        remove.type = 'button';
        remove.setAttribute('aria-label', 'Remove ' + group.title + ' from the list');
        remove.addEventListener('click', function () {
          var d = load();
          removeGroup(d, group.id);
          save(d);
          render();
        });
        head.appendChild(h2);
        head.appendChild(remove);
        section.appendChild(head);

        var ul = el('ul', 'list-items');
        group.items.forEach(function (item, index) {
          var li = el('li');
          var label = el('label', item.done ? 'done' : null);
          var box = el('input');
          box.type = 'checkbox';
          box.checked = !!item.done;
          box.addEventListener('change', function () {
            var d = load();
            var g = findGroup(d, group.id);
            if (g && g.items[index]) {
              g.items[index].done = box.checked;
              save(d);
            }
            label.classList.toggle('done', box.checked);
            renderFooter();
            updateNavCount();
          });
          label.appendChild(box);
          label.appendChild(el('span', null, item.text));
          li.appendChild(label);
          ul.appendChild(li);
        });
        section.appendChild(ul);
        root.appendChild(section);
      });

      // Add your own item
      var form = el('form', 'list-add');
      var input = el('input');
      input.type = 'text';
      input.placeholder = 'Add your own item';
      input.setAttribute('aria-label', 'Add your own item');
      input.autocomplete = 'off';
      input.enterKeyHint = 'done';
      var add = el('button', 'list-button primary', 'Add');
      add.type = 'submit';
      form.appendChild(input);
      form.appendChild(add);
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        var text = input.value.replace(/\s+/g, ' ').trim();
        if (!text) return;
        var d = load();
        var extras = findGroup(d, EXTRAS);
        if (!extras) {
          extras = { id: EXTRAS, title: 'Other items', url: '', items: [] };
          d.groups.push(extras);
        }
        extras.items.push({ text: text, done: false });
        save(d);
        render();
        var again = root.querySelector('.list-add input');
        if (again) again.focus();
      });
      root.appendChild(form);

      root.appendChild(el('div', 'list-footer'));
      renderFooter();
      updateNavCount();
    }

    function renderFooter() {
      var footer = root.querySelector('.list-footer');
      if (!footer) return;
      footer.textContent = '';
      var data = load();
      var total = 0;
      var done = 0;
      data.groups.forEach(function (g) {
        g.items.forEach(function (item) { total++; if (item.done) done++; });
      });
      if (total) {
        footer.appendChild(el('span', 'list-summary', (total - done) + ' of ' + total + ' left to get'));
        if (done) {
          var clearDone = el('button', 'list-button', 'Clear checked');
          clearDone.type = 'button';
          clearDone.addEventListener('click', function () {
            var d = load();
            d.groups.forEach(function (g) {
              g.items = g.items.filter(function (item) { return !item.done; });
            });
            d.groups = d.groups.filter(function (g) { return g.items.length; });
            save(d);
            render();
          });
          footer.appendChild(clearDone);
        }
        var clearAll = el('button', 'list-button', 'Clear list');
        clearAll.type = 'button';
        clearAll.addEventListener('click', function () {
          if (clearAll.dataset.armed) {
            save({ groups: [] });
            render();
          } else {
            clearAll.dataset.armed = '1';
            clearAll.textContent = 'Tap again to clear everything';
          }
        });
        footer.appendChild(clearAll);
      }
    }

    render();
    // Keep the page current if the list changes in another tab.
    window.addEventListener('storage', function (event) {
      if (event.key === KEY) render();
    });
  }

  function init() {
    updateNavCount();
    initRecipePage();
    initListPage();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
  // Pages restored from the back/forward cache need a fresh read.
  window.addEventListener('pageshow', function (event) {
    if (event.persisted) location.reload();
  });
})();
