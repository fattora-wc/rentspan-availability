(function () {
  document.querySelectorAll('.rs-booking').forEach(function (root) {
    var d = root.dataset, proxy = d.proxy;
    var cal = root.querySelector('.rs-cal'), label = root.querySelector('.rs-month');
    var summary = root.querySelector('.rs-summary'), status = root.querySelector('.rs-status');
    var add = root.querySelector('.rs-add');
    var blocked = {}, deposit = 0, start = null, end = null;
    var now = new Date(); var year = now.getFullYear(), month = now.getMonth();
    function iso(y, m, day) { return y + '-' + String(m + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0'); }
    var today = iso(now.getFullYear(), now.getMonth(), now.getDate());
    function days(a, b) { var out = [], t = new Date(a + 'T00:00:00Z').getTime(), e = new Date(b + 'T00:00:00Z').getTime(); for (; t <= e; t += 86400000) out.push(new Date(t).toISOString().slice(0, 10)); return out; }
    function rangeOk(a, b) { return days(a, b).every(function (x) { return !blocked[x]; }); }
    function money(n) { return (Math.round(n * 100) / 100).toFixed(2) + ' ' + d.currency; }

    function render() {
      label.textContent = new Date(year, month, 1).toLocaleString(undefined, { month: 'long', year: 'numeric' });
      cal.innerHTML = '';
      ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach(function (n) { var h = document.createElement('div'); h.className = 'rs-h'; h.textContent = n; cal.appendChild(h); });
      var first = (new Date(year, month, 1).getDay() + 6) % 7;
      for (var i = 0; i < first; i++) cal.appendChild(document.createElement('div'));
      var n = new Date(year, month + 1, 0).getDate();
      for (var day = 1; day <= n; day++) {
        (function (day) {
          var key = iso(year, month, day), el = document.createElement('button');
          el.type = 'button'; el.textContent = day; el.className = 'rs-day'; el.dataset.date = key;
          var off = key < today || blocked[key];
          if (off) { el.classList.add('rs-blocked'); el.disabled = true; if (blocked[key]) el.title = 'Booked'; }
          if (start && key === start || end && key === end) el.classList.add('rs-sel');
          else if (start && end && key > start && key < end) el.classList.add('rs-inrange');
          el.addEventListener('click', function () { pick(key); });
          cal.appendChild(el);
        })(day);
      }
    }
    function pick(key) {
      status.textContent = ''; status.className = 'rs-msg rs-status';
      if (!start || (start && end)) { start = key; end = null; }
      else if (key < start) { start = key; }
      else if (!rangeOk(start, key)) { start = key; end = null; status.className = 'rs-msg rs-status rs-err'; status.textContent = 'That range includes booked days.'; }
      else { end = key; }
      update(); render();
    }
    function update() {
      if (start && end) {
        var n = days(start, end).length, rent = n * parseFloat(d.price);
        summary.textContent = start + ' to ' + end + ': ' + n + ' day(s) x ' + money(parseFloat(d.price)) + ' = ' + money(rent) +
          (deposit > 0 ? ' + deposit ' + money(deposit) : '');
        add.disabled = false;
      } else {
        summary.textContent = start ? 'Now pick the last day.' : 'Pick the first day. Grey days are already booked.';
        add.disabled = true;
      }
    }
    var q = new URLSearchParams(location.search);
    fetch(proxy + '/blocked?product_id=' + d.productId).then(function (r) { return r.json(); }).then(function (data) {
      if (!data.rental) { root.style.display = 'none'; return; }
      deposit = data.deposit; (data.blocked || []).forEach(function (x) { blocked[x] = 1; });
      var s = q.get('rs_start'), e = q.get('rs_end');
      if (s && e && s >= today && rangeOk(s, e)) { start = s; end = e; var p = s.split('-'); year = +p[0]; month = +p[1] - 1; }
      update(); render();
    }).catch(function () { summary.textContent = 'Could not load availability.'; });
    root.querySelector('.rs-prev').addEventListener('click', function () { month--; if (month < 0) { month = 11; year--; } render(); });
    root.querySelector('.rs-next').addEventListener('click', function () { month++; if (month > 11) { month = 0; year++; } render(); });

    add.addEventListener('click', function () {
      add.disabled = true; status.className = 'rs-msg rs-status'; status.textContent = 'Checking dates...';
      fetch(proxy + '/deposit', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: d.productId, start: start, end: end }) })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          if (!res.ok) throw new Error(res.j.error || 'Could not reserve');
          var n = days(start, end).length;
          var items = [{ id: +d.variantId, quantity: n, properties: { 'Rental start': start, 'Rental end': end, 'Rental days': String(n) } }];
          if (res.j.variantId) items.push({ id: +res.j.variantId, quantity: 1, properties: { 'Deposit for': d.title + ' ' + start + ' to ' + end } });
          return fetch('/cart/add.js', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: items }) });
        })
        .then(function (r) { if (!r.ok) throw new Error('Could not add to cart'); return r.json(); })
        .then(function () { status.textContent = 'Added. Going to checkout...'; location.href = '/checkout'; })
        .catch(function (e) { status.className = 'rs-msg rs-status rs-err'; status.textContent = e.message; add.disabled = false; });
    });
  });
})();
