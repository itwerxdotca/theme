/**
 * @file
 * Trips page: drag a stop by its handle to change the trip's order.
 *
 * Each list of stops in the trips accordion (ol.tc-stops with
 * data-tc-order-url) becomes sortable with core's Sortable, which works
 * with touch. On drop the numbers update and the new order is posted to
 * helper_module.trip_order (TripStopsHelper checks the trip is the
 * member's). If saving fails, the page reloads to show the saved order.
 *
 * Remove on saved places and towns (a.tc-unsave): posts to Flag's AJAX
 * unflag route (data-tc-unsave-url) and fades the row out, with no reload.
 * If that fails, the link's own address (Flag's no-JavaScript route) is
 * followed instead.
 */
(function (Drupal, once, Sortable) {
  'use strict';

  function renumber(list) {
    list.querySelectorAll('.tc-stop__num').forEach(function (num, index) {
      num.textContent = index + 1;
    });
  }

  function save(list) {
    var stops = Array.prototype.map.call(
      list.querySelectorAll('[data-tc-stop]'),
      function (item) { return parseInt(item.dataset.tcStop, 10); }
    );
    list.classList.add('is-saving');
    fetch(list.dataset.tcOrderUrl, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stops: stops })
    })
      .then(function (response) {
        if (!response.ok) {
          throw new Error(response.status);
        }
        list.classList.remove('is-saving');
      })
      .catch(function () {
        window.location.reload();
      });
  }

  Drupal.behaviors.tcTripStops = {
    attach: function (context) {
      once('tc-trip-stops', 'ol.tc-stops[data-tc-order-url]', context).forEach(function (list) {
        Sortable.create(list, {
          handle: '.tc-stop__handle',
          draggable: '.tc-stop',
          animation: 150,
          ghostClass: 'tc-stop--ghost',
          chosenClass: 'tc-stop--chosen',
          onEnd: function (event) {
            if (event.oldIndex === event.newIndex) {
              return;
            }
            renumber(list);
            save(list);
          }
        });
      });
    }
  };

  Drupal.behaviors.tcUnsave = {
    attach: function (context) {
      once('tc-unsave', 'a.tc-unsave[data-tc-unsave-url]', context).forEach(function (link) {
        link.addEventListener('click', function (event) {
          var row = link.closest('.tc-place-row');
          if (!row) {
            return;
          }
          event.preventDefault();
          link.classList.add('disabled');
          link.setAttribute('aria-disabled', 'true');
          fetch(link.dataset.tcUnsaveUrl, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'X-Requested-With': 'XMLHttpRequest' }
          })
            .then(function (response) {
              if (!response.ok) {
                throw new Error(response.status);
              }
              row.style.transition = 'opacity 0.2s';
              row.style.opacity = '0';
              window.setTimeout(function () { row.remove(); }, 200);
            })
            .catch(function () {
              window.location.href = link.href;
            });
        });
      });
    }
  };
})(Drupal, once, Sortable);
