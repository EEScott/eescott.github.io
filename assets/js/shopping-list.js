// Shopping list built from recipes.
// Everything is kept in this browser's localStorage. Nothing is sent anywhere,
// so the list is only visible on the device that made it.
(function () {
  'use strict';

  var KEY = 'shoppingList.v1';
  var EXTRAS = 'extras';
  // How much of a recipe to shop for: half, one batch, double and so on.
  var SCALES = [0.5, 1, 1.5, 2, 3, 4];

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
    return combine(data).filter(function (line) { return !line.done; }).length;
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

  // ---- Combining the same ingredient across recipes ----

  var UNIT_WORDS = {
    tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp',
    tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp',
    cup: 'cup', cups: 'cup',
    qt: 'qt', quart: 'qt', quarts: 'qt',
    oz: 'oz', ounce: 'oz', ounces: 'oz',
    lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb',
    clove: 'clove', cloves: 'clove',
    can: 'can', cans: 'can',
    jar: 'jar', jars: 'jar',
    dash: 'dash', dashes: 'dash',
    part: 'part', parts: 'part'
  };
  var UNIT_PLURALS = { cup: 'cups', clove: 'cloves', can: 'cans', jar: 'jars', dash: 'dashes', part: 'parts' };
  // Units that convert into each other, as multiples of the smallest one.
  var FAMILIES = [
    { tsp: 1, tbsp: 3, cup: 48, qt: 192 },
    { oz: 1, lb: 16 }
  ];
  // Words that describe how an ingredient is prepared, not what to buy.
  var PREP_WORDS = /\b(large|medium|small|fresh|freshly|minced|chopped|finely|thinly|sliced|crushed|diced|grated|packed|store-bought)\b/g;
  var NUMBER = '(\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d*\\.?\\d+)';
  var AMOUNT = new RegExp('^' + NUMBER + '(?:\\s*(?:-|\u2013|to)\\s*' + NUMBER + ')?\\s*');

  function toNumber(text) {
    var total = 0;
    text.trim().split(/\s+/).forEach(function (part) {
      var frac = part.split('/');
      total += frac.length === 2 ? Number(frac[0]) / Number(frac[1]) : Number(part);
    });
    return total;
  }

  function singular(word) {
    if (/(ches|shes|sses|xes|oes)$/.test(word)) return word.slice(0, -2);
    if (/ies$/.test(word)) return word.slice(0, -3) + 'y';
    if (/s$/.test(word) && !/(ss|us)$/.test(word)) return word.slice(0, -1);
    return word;
  }

  // Splits "2 tbsp olive oil, divided" into an amount, a unit and a name,
  // plus a key used to spot the same ingredient written another way.
  function parseIngredient(text) {
    var rest = text.replace(/\s+/g, ' ').trim();
    var lo = null;
    var hi = null;
    var unit = '';
    var match = AMOUNT.exec(rest);
    if (match) {
      lo = toNumber(match[1]);
      hi = match[2] ? toNumber(match[2]) : lo;
      rest = rest.slice(match[0].length);
      var word = /^([A-Za-z]+)\.?(?=\s|$)\s*/.exec(rest);
      if (word && UNIT_WORDS[word[1].toLowerCase()]) {
        unit = UNIT_WORDS[word[1].toLowerCase()];
        rest = rest.slice(word[0].length);
      }
    }
    // What follows the amount, as written, for showing a scaled single line.
    var tail = rest;
    var leadUnit = unit;
    rest = rest.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    rest = rest.replace(/^(pinch|drizzle|splash) of /i, '').replace(/^of /i, '');
    var name = rest.split(',')[0]
      .replace(/\s+(to taste|for garnish|for serving|of choice)$/i, '')
      .replace(/\*+$/, '')
      .trim();
    if (!unit && lo != null) {
      // "2 garlic cloves" means the same as "2 cloves garlic".
      var counted = name.replace(/\bcloves?\b/i, '').replace(/\s+/g, ' ').trim();
      if (counted !== name && counted) { unit = 'clove'; name = counted; }
    }
    var key = name.toLowerCase().replace(PREP_WORDS, ' ').replace(/[^a-z0-9\u00c0-\u024f ]/g, ' ')
      .split(/\s+/).filter(Boolean).map(singular).join(' ');
    return { lo: lo, hi: hi, unit: unit, name: name, key: key, tail: tail, leadUnit: leadUnit };
  }

  function formatNumber(n) {
    var whole = Math.floor(n + 1e-9);
    var frac = n - whole;
    if (frac < 0.005) return String(whole);
    var denominators = [2, 3, 4, 6, 8];
    for (var i = 0; i < denominators.length; i++) {
      var d = denominators[i];
      var num = Math.round(frac * d);
      if (num > 0 && num < d && Math.abs(frac - num / d) < 0.005) {
        return (whole ? whole + ' ' : '') + num + '/' + d;
      }
    }
    return String(Math.round(n * 100) / 100);
  }

  // Whether an amount is one you could measure out in that unit.
  function isTidy(n, unit) {
    var denominators = unit === 'cup' ? [1, 2, 3, 4] : [1, 2, 4];
    return denominators.some(function (d) { return Math.abs(n * d - Math.round(n * d)) < 0.02; });
  }

  function formatAmount(lo, hi, unit) {
    var text = formatNumber(lo);
    if (hi - lo > 0.005) text += '\u2013' + formatNumber(hi);
    if (unit) text += ' ' + (hi > 1 && UNIT_PLURALS[unit] ? UNIT_PLURALS[unit] : unit);
    return text;
  }

  // Adds up amounts kept per unit, folding units of one family (tsp, tbsp,
  // cups) into a single figure when that comes out as a tidy number.
  function describeAmounts(amounts) {
    var units = Object.keys(amounts);
    FAMILIES.forEach(function (family) {
      var present = units.filter(function (u) { return family[u]; });
      if (present.length < 2) return;
      var lo = 0;
      var hi = 0;
      present.forEach(function (u) { lo += amounts[u].lo * family[u]; hi += amounts[u].hi * family[u]; });
      present.sort(function (a, b) { return family[b] - family[a]; });
      for (var i = 0; i < present.length; i++) {
        var size = family[present[i]];
        if (lo / size >= 0.25 && isTidy(lo / size, present[i]) && isTidy(hi / size, present[i])) {
          present.forEach(function (u) { delete amounts[u]; });
          amounts[present[i]] = { lo: lo / size, hi: hi / size };
          units = Object.keys(amounts);
          return;
        }
      }
    });
    return units.map(function (u) { return formatAmount(amounts[u].lo, amounts[u].hi, u); });
  }

  // One line per ingredient. A line that comes from a single entry keeps its
  // original wording; a line built from several shows the total.
  function combine(data) {
    var lines = [];
    var byKey = {};
    data.groups.forEach(function (group) {
      group.items.forEach(function (item, index) {
        var parsed = parseIngredient(item.text);
        var scale = group.scale || 1;
        if (parsed.lo != null) { parsed.lo *= scale; parsed.hi *= scale; }
        var line = parsed.key ? byKey[parsed.key] : null;
        if (!line) {
          line = { parts: [], refs: [], sources: [] };
          if (parsed.key) byKey[parsed.key] = line;
          lines.push(line);
        }
        line.parts.push({ text: item.text, parsed: parsed, scaled: scale !== 1 });
        line.refs.push({ group: group.id, index: index, done: !!item.done });
        if (group.id !== EXTRAS && line.sources.indexOf(group.title) < 0) line.sources.push(group.title);
      });
    });
    lines.forEach(function (line) {
      line.done = line.refs.every(function (ref) { return ref.done; });
      if (line.parts.length === 1) {
        var only = line.parts[0];
        line.label = only.scaled && only.parsed.lo != null
          ? formatAmount(only.parsed.lo, only.parsed.hi, only.parsed.leadUnit) + ' ' +
            // Notes with their own numbers, like "(2 cans)", would no longer be right.
            only.parsed.tail.replace(/\s*\([^)]*\d[^)]*\)/g, '').trim()
          : only.text;
        return;
      }
      var amounts = {};
      var unmeasured = false;
      var name = '';
      var biggest = -1;
      line.parts.forEach(function (part) {
        var p = part.parsed;
        if (p.lo == null) {
          unmeasured = true;
        } else {
          if (!amounts[p.unit]) amounts[p.unit] = { lo: 0, hi: 0 };
          amounts[p.unit].lo += p.lo;
          amounts[p.unit].hi += p.hi;
        }
        // Take the wording from the largest entry, so plurals read right.
        var weight = p.lo == null ? 0 : p.hi;
        if (weight > biggest) { biggest = weight; name = p.name; }
      });
      // "1 large yellow onion" twice reads as "2 large yellow onions".
      var counted = amounts[''];
      if (counted && Object.keys(amounts).length === 1 && counted.hi > 1 && /[a-rt-z]$/i.test(name)) name += 's';
      var described = describeAmounts(amounts);
      if (described.length) {
        line.label = described.join(' + ') + ' ' + name + (unmeasured ? ', plus extra' : '');
      } else {
        line.label = name;
      }
    });
    return lines;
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

      var lines = combine(data);
      if (lines.length) {
        var ul = el('ul', 'list-items');
        lines.forEach(function (line) {
          var li = el('li');
          var label = el('label', line.done ? 'done' : null);
          var box = el('input');
          box.type = 'checkbox';
          box.checked = line.done;
          box.addEventListener('change', function () {
            var d = load();
            line.refs.forEach(function (ref) {
              var g = findGroup(d, ref.group);
              if (g && g.items[ref.index]) g.items[ref.index].done = box.checked;
            });
            save(d);
            label.classList.toggle('done', box.checked);
            renderFooter();
            updateNavCount();
          });
          var text = el('span', 'list-item-text');
          text.appendChild(el('span', 'list-item-name', line.label));
          if (line.sources.length) text.appendChild(el('span', 'list-item-source', line.sources.join(', ')));
          label.appendChild(box);
          label.appendChild(text);
          li.appendChild(label);
          ul.appendChild(li);
        });
        root.appendChild(ul);
      }

      var recipesSection = null;
      var recipeGroups = visible.filter(function (g) { return g.id !== EXTRAS; });
      if (recipeGroups.length) {
        var section = el('section', 'list-recipes');
        section.appendChild(el('h2', null, 'Recipes on this list'));
        var recipeList = el('ul');
        recipeGroups.forEach(function (group) {
          var row = el('li');
          var a = el('a', null, group.title);
          a.href = group.url;
          var scale = group.scale || 1;
          var stepper = el('span', 'list-scale');
          stepper.setAttribute('role', 'group');
          stepper.setAttribute('aria-label', 'Amount of ' + group.title);
          [-1, 1].forEach(function (direction) {
            var at = SCALES.indexOf(scale);
            var next = SCALES[at + direction];
            var step = el('button', 'list-scale-button', direction < 0 ? '\u2212' : '+');
            step.type = 'button';
            step.disabled = next == null;
            step.setAttribute('aria-label', (direction < 0 ? 'Make less of ' : 'Make more of ') + group.title);
            step.addEventListener('click', function () {
              var d = load();
              var g = findGroup(d, group.id);
              if (!g) return;
              g.scale = next;
              save(d);
              render();
            });
            if (direction > 0) stepper.appendChild(el('span', 'list-scale-value', formatNumber(scale) + '\u00d7'));
            stepper.appendChild(step);
          });
          var remove = el('button', 'list-text-button', 'Remove');
          remove.type = 'button';
          remove.setAttribute('aria-label', 'Remove ' + group.title + ' from the list');
          remove.addEventListener('click', function () {
            var d = load();
            removeGroup(d, group.id);
            save(d);
            render();
          });
          row.appendChild(a);
          row.appendChild(stepper);
          row.appendChild(remove);
          recipeList.appendChild(row);
        });
        section.appendChild(recipeList);
        recipesSection = section;
      }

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
      if (recipesSection) root.appendChild(recipesSection);
      renderFooter();
      updateNavCount();
    }

    function renderFooter() {
      var footer = root.querySelector('.list-footer');
      if (!footer) return;
      footer.textContent = '';
      var lines = combine(load());
      var total = lines.length;
      var done = lines.filter(function (line) { return line.done; }).length;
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
