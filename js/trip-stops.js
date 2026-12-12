/**
 * @file
 * Trips page: drag a stop by its handle to change the trip's order.
 *
 * In the trips accordion a trip's towns (.tc-town-groups with
 * data-tc-order-url) are sortable by their handle, each carrying its
 * places, and the places are sortable within their town, with core's
 * Sortable, which works with touch. On drop the town numbers update and
 * the trip's whole order (town by town) is posted to
 * helper_module.trip_order (TripStopsHelper checks the trip is the
 * member's). If saving fails, the page reloads to show the saved order.
 *
 * Remove on saved places and towns (a.tc-unsave): posts to Flag's AJAX
 * unflag route (data-tc-unsave-url) and fades the row or tile out, with no
 * reload.
 * If that fails, the link's own address (Flag's no-JavaScript route) is
 * followed instead.
 */
(function (Drupal, once, Sortable) {
  'use strict';

  function renumber(groups) {
    groups.querySelectorAll('.tc-town-group__head .tc-stop__num').forEach(function (num, index) {
      num.textContent = index + 1;
    });
  }

  function save(list) {
    // The trip's order: each town's own stop (if it has one), then its
    // places, town by town.
    var stops = [];
    list.querySelectorAll('.tc-town-group').forEach(function (group) {
      if (group.dataset.tcTownStop) {
        stops.push(parseInt(group.dataset.tcTownStop, 10));
      }
      group.querySelectorAll('[data-tc-stop]').forEach(function (item) {
        stops.push(parseInt(item.dataset.tcStop, 10));
      });
    });
    list.classList.add('opacity-75');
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
        list.classList.remove('opacity-75');
      })
      .catch(function () {
        window.location.reload();
      });
  }

  Drupal.behaviors.tcTripStops = {
    attach: function (context) {
      once('tc-trip-stops', '.tc-town-groups[data-tc-order-url]', context).forEach(function (groups) {
        var options = {
          animation: 150,
          ghostClass: 'opacity-50',
          chosenClass: 'shadow',
          onEnd: function (event) {
            if (event.oldIndex === event.newIndex) {
              return;
            }
            renumber(groups);
            save(groups);
          }
        };
        // Towns, each carrying its places.
        Sortable.create(groups, Object.assign({}, options, {
          handle: '.tc-town-group__head .tc-stop__handle',
          draggable: '.tc-town-group'
        }));
        // Places within their town.
        groups.querySelectorAll('ol.tc-stops').forEach(function (list) {
          Sortable.create(list, Object.assign({}, options, {
            handle: '.tc-stop__handle',
            draggable: '.tc-stop'
          }));
        });
      });
    }
  };

  Drupal.behaviors.tcUnsave = {
    attach: function (context) {
      once('tc-unsave', 'a.tc-unsave[data-tc-unsave-url]', context).forEach(function (link) {
        link.addEventListener('click', function (event) {
          var row = link.closest('.tc-town-tile-wrap') || link.closest('.tc-place-row');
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
