/**
 * @file
 * Trips page: Up and Down buttons change a trip's order.
 *
 * In the trips accordion a trip's towns (.tc-town-groups with
 * data-tc-order-url) each have Up and Down buttons (data-tc-move) and move
 * with their places; places move within their town. After a move:
 * - the town numbers update, and so do the arrows: no Up on the first item
 *   and no Down on the last (Bootstrap's .invisible, so the rows stay lined
 *   up);
 * - focus stays on the button that was pressed, or moves to the other one
 *   when that button is now hidden, and screen readers hear the new
 *   position (Drupal.announce, with the item's data-tc-name);
 * - half a second after the last move the trip's whole order (town by town)
 *   is posted to helper_module.trip_order (TripStopsHelper checks the trip
 *   is the member's), so several quick taps make one save. A move made
 *   while a save is on its way is saved right after it. If saving fails,
 *   the page reloads to show the saved order.
 *
 * Confirm on a town's x when it has places (form[data-tc-confirm]): opens
 * the modal #tc-remove-town with the title and text the form carries.
 * Remove sends the form; Cancel, the modal's X or Esc close it and put
 * focus back on the town's x. Without the modal the form is sent as usual.
 *
 * Remove on the bucket list (a.tc-unsave, views-view--tc-trips.html.twig):
 * posts to Flag's AJAX unflag route (data-tc-unsave-url) and fades out the
 * nearest [data-tc-unsave-row] (a place's row, or a saved town's card with
 * no places), with no reload. A card marked [data-tc-unsave-empty] goes too
 * once its last row has. A link with no data-tc-unsave-url, or with no
 * marked row around it, is followed as usual. If the post fails, the link's
 * own address (Flag's no-JavaScript route) is followed instead.
 */
(function (Drupal, once) {
  'use strict';

  var SAVE_DELAY = 500;

  // The town form waiting for the confirm modal's answer.
  var confirmForm = null;

  function renumber(groups) {
    groups.querySelectorAll('.tc-town-group__head .tc-stop__num').forEach(function (num, index) {
      num.textContent = index + 1;
    });
  }

  // An item's own Up or Down button (a town's are in its head, not among
  // its places).
  function moveButton(item, direction) {
    var scope = item.classList.contains('tc-town-group') ? item.querySelector('.tc-town-group__head') : item;
    return scope.querySelector('[data-tc-move="' + direction + '"]');
  }

  // No Up on the first item, no Down on the last.
  function refreshArrows(items) {
    items.forEach(function (item, index) {
      moveButton(item, 'up').classList.toggle('invisible', index === 0);
      moveButton(item, 'down').classList.toggle('invisible', index === items.length - 1);
    });
  }

  // The trip's order: each town's own stop (if it has one), then its
  // places, town by town.
  function stopOrder(groups) {
    var stops = [];
    groups.querySelectorAll('.tc-town-group').forEach(function (group) {
      if (group.dataset.tcTownStop) {
        stops.push(parseInt(group.dataset.tcTownStop, 10));
      }
      group.querySelectorAll('[data-tc-stop]').forEach(function (item) {
        stops.push(parseInt(item.dataset.tcStop, 10));
      });
    });
    return stops;
  }

  Drupal.behaviors.tcTripStops = {
    attach: function (context) {
      once('tc-trip-stops', '.tc-town-groups[data-tc-order-url]', context).forEach(function (groups) {
        var timer = null;
        var saving = false;
        var pending = false;

        function save() {
          if (saving) {
            pending = true;
            return;
          }
          saving = true;
          groups.classList.add('opacity-75');
          fetch(groups.dataset.tcOrderUrl, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ stops: stopOrder(groups) })
          })
            .then(function (response) {
              if (!response.ok) {
                throw new Error(response.status);
              }
              saving = false;
              groups.classList.remove('opacity-75');
              if (pending) {
                pending = false;
                save();
              }
            })
            .catch(function () {
              window.location.reload();
            });
        }

        groups.addEventListener('click', function (event) {
          var button = event.target.closest('[data-tc-move]');
          if (!button || !groups.contains(button)) {
            return;
          }
          var item = button.closest('.tc-stop') || button.closest('.tc-town-group');
          var up = button.dataset.tcMove === 'up';
          var sibling = up ? item.previousElementSibling : item.nextElementSibling;
          if (!sibling) {
            return;
          }
          item.parentNode.insertBefore(item, up ? sibling : sibling.nextElementSibling);

          var items = Array.prototype.slice.call(item.parentNode.children);
          refreshArrows(items);
          renumber(groups);
          (button.classList.contains('invisible') ? moveButton(item, up ? 'down' : 'up') : button).focus();
          Drupal.announce(Drupal.t('@name moved to position @position of @total.', {
            '@name': item.dataset.tcName || '',
            '@position': items.indexOf(item) + 1,
            '@total': items.length
          }));

          window.clearTimeout(timer);
          timer = window.setTimeout(save, SAVE_DELAY);
        });
      });
    }
  };

  Drupal.behaviors.tcConfirmRemove = {
    attach: function (context) {
      var modalElement = document.getElementById('tc-remove-town');
      if (!modalElement || !window.bootstrap) {
        return;
      }
      var modal = window.bootstrap.Modal.getOrCreateInstance(modalElement);

      once('tc-confirm-modal', modalElement).forEach(function () {
        modalElement.querySelector('[data-tc-confirm-ok]').addEventListener('click', function () {
          var form = confirmForm;
          confirmForm = null;
          if (form) {
            // form.submit() skips the submit listener below.
            form.submit();
          }
        });
        modalElement.addEventListener('hidden.bs.modal', function () {
          if (confirmForm) {
            var button = confirmForm.querySelector('button[type="submit"]');
            confirmForm = null;
            if (button) {
              button.focus();
            }
          }
        });
      });

      once('tc-confirm', 'form[data-tc-confirm]', context).forEach(function (form) {
        form.addEventListener('submit', function (event) {
          event.preventDefault();
          confirmForm = form;
          modalElement.querySelector('.modal-title').textContent = form.dataset.tcConfirmTitle || '';
          modalElement.querySelector('[data-tc-confirm-body]').textContent = form.dataset.tcConfirmText || '';
          modal.show();
        });
      });
    }
  };

  Drupal.behaviors.tcUnsave = {
    attach: function (context) {
      once('tc-unsave', 'a.tc-unsave[data-tc-unsave-url]', context).forEach(function (link) {
        link.addEventListener('click', function (event) {
          var row = link.closest('[data-tc-unsave-row]');
          if (!row) {
            return;
          }
          var card = row.parentElement ? row.parentElement.closest('[data-tc-unsave-empty]') : null;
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
              window.setTimeout(function () {
                row.remove();
                if (card && !card.querySelector('[data-tc-unsave-row]')) {
                  card.remove();
                }
              }, 200);
            })
            .catch(function () {
              window.location.href = link.href;
            });
        });
      });
    }
  };
})(Drupal, once);
