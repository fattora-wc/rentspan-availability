(function () {
  document.querySelectorAll('.rs-box[id^="rs-search-"]').forEach(function (root) {
    var from = root.querySelector('.rs-from'), to = root.querySelector('.rs-to');
    var msg = root.querySelector('.rs-msg'), grid = root.querySelector('.rs-grid');
    var proxy = root.dataset.proxy;
    var today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    from.min = to.min = today;
    var q = new URLSearchParams(location.search);
    if (q.get('rs_start')) from.value = q.get('rs_start');
    if (q.get('rs_end')) to.value = q.get('rs_end');
    from.addEventListener('change', function () { if (!to.value || to.value < from.value) to.value = from.value; to.min = from.value; });
    root.querySelector('.rs-go').addEventListener('click', function () {
      msg.className = 'rs-msg'; grid.innerHTML = '';
      if (!from.value || !to.value) { msg.textContent = 'Pick both dates.'; return; }
      msg.textContent = 'Searching...';
      fetch(proxy + '/availability?start=' + from.value + '&end=' + to.value)
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (d.error) { msg.className = 'rs-msg rs-err'; msg.textContent = d.error; return; }
          var free = d.products.filter(function (p) { return p.available; }).length;
          msg.textContent = free + ' of ' + d.products.length + ' items available ' + d.start + ' to ' + d.end;
          d.products.forEach(function (p) {
            var a = document.createElement(p.available ? 'a' : 'div');
            a.className = 'rs-card' + (p.available ? '' : ' rs-out');
            if (p.available) a.href = '/products/' + p.handle + '?rs_start=' + d.start + '&rs_end=' + d.end;
            a.innerHTML = (p.image ? '<img alt="" src="' + p.image + '">' : '') +
              '<div><strong></strong></div><div>' + p.pricePerDay + ' ' + p.currency + ' / day' +
              (p.deposit > 0 ? ' + ' + p.deposit + ' deposit' : '') + '</div>' +
              '<span class="rs-tag">' + (p.available ? 'Available' : 'Booked') + '</span>';
            a.querySelector('strong').textContent = p.title;
            grid.appendChild(a);
          });
        })
        .catch(function () { msg.className = 'rs-msg rs-err'; msg.textContent = 'Search failed. Try again.'; });
    });
  });
})();
