/**
 * @file
 * Keeps --header-h in sync with the fixed header's real rendered height,
 * and moves the listing category menu's panels out of its scrolling row
 * (see the second behavior below). Also site-wide: the "near me" button on
 * the front page, the focus outline shown only after keyboard use, and
 * pull down to refresh in the installed app, and the "Make your account
 * public?" pop-up on the Account form, the unread notifications count on
 * the Account menu button, and the Check in button on place pages (the last
 * five behaviors below).
 *
 * The header's height isn't constant — the logo and icon sizes change at
 * breakpoints (see .navbar-brand img and .site-header i.la rules in
 * style.css), so anything offset from the header (hero top padding,
 * offcanvas top position) needs the *actual* height, not a fixed guess.
 * This sets --header-h on the root element so style.css can reference one
 * source of truth instead of separate hardcoded pixel values.
 */
(function (Drupal, once) {
  'use strict';

  // Opened from the home screen (the same test as js/get-app.js).
  var installed = window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true;

  /**
   * Asks the device for its location once ("near me" and Check in). failed()
   * gets the browser's error (code 1 refused, 2 unavailable, 3 too slow), or
   * code 0 when the browser can't share a location at all.
   */
  function locate(options, found, failed) {
    if (!('geolocation' in navigator)) {
      failed({ code: 0 });
      return;
    }
    navigator.geolocation.getCurrentPosition(found, failed, options);
  }

  function setHeaderHeightVar() {
  var header = document.querySelector('.site-header');
  if (!header) {
    return;
  }
  var height = Math.ceil(header.getBoundingClientRect().height);
  document.documentElement.style.setProperty('--header-h', height + 'px');
  }

  Drupal.behaviors.headerHeight = {
  attach: function (context) {
    once('header-height', 'body', context).forEach(function () {
    setHeaderHeightVar();

    var header = document.querySelector('.site-header');
    if (header && 'ResizeObserver' in window) {
      // Recalculates automatically on breakpoint changes, admin toolbar
      // toggling, or any future header content change — no media query
      // upkeep required.
      new ResizeObserver(setHeaderHeightVar).observe(header);
    }
    else {
      // Fallback for browsers without ResizeObserver.
      window.addEventListener('resize', setHeaderHeightVar);
      window.addEventListener('orientationchange', setHeaderHeightVar);
    }

    // Web fonts loading after first paint can shift text/icon size and
    // therefore header height — recheck once fonts are ready.
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(setHeaderHeightVar);
    }
    });
  }
  };

  /**
   * Listing category menu (hierarchical-taxonomy-menu.html.twig): moves each
   * category's subcategory panel out of the sideways-scrolling icon row to
   * just after it, inside the same block. Safari on iPhone clips or hides
   * anything inside a scrolling row, so the panel can't stay in it.
   * Bootstrap's dropdown is set up first, so it keeps opening and closing
   * the panel wherever it is. Panel styles: the menu section of style.css.
   */
  Drupal.behaviors.taxonomyMenuPanels = {
  attach: function (context) {
    var desktop = window.matchMedia('(min-width: 992px)');
    var hoverDesktop = window.matchMedia('(hover: hover) and (min-width: 992px)');
    once('taxonomy-menu-panels', '.hierarchical-taxonomy-menu.nav', context).forEach(function (row) {
    row.querySelectorAll(':scope > .nav-item > [data-bs-toggle="dropdown"]').forEach(function (toggle) {
      var panel = toggle.nextElementSibling;
      if (panel && panel.classList.contains('dropdown-menu')) {
      var dropdown = bootstrap.Dropdown.getOrCreateInstance(toggle);
      row.parentNode.appendChild(panel);
      // Desktop with a mouse: also open on hover, and close shortly after
      // the pointer leaves both the icon and its panel (the delay lets
      // it cross the gap between them).
      if (hoverDesktop.matches) {
        var closeTimer;
        var open = function () {
        clearTimeout(closeTimer);
        if (!panel.classList.contains('show')) {
          dropdown.show();
        }
        };
        var close = function () {
        closeTimer = setTimeout(function () { dropdown.hide(); }, 200);
        };
        [toggle.parentNode, panel].forEach(function (el) {
        el.addEventListener('mouseenter', open);
        el.addEventListener('mouseleave', close);
        });
      }
      // Desktop: centre the 16rem panel under its icon, kept within
      // the block. Phones: full width (the CSS default).
      toggle.addEventListener('shown.bs.dropdown', function () {
        if (!desktop.matches) {
        panel.style.left = '';
        return;
        }
        var block = row.closest('.block-hierarchical-taxonomy-menu').getBoundingClientRect();
        var icon = toggle.getBoundingClientRect();
        var left = icon.left + icon.width / 2 - block.left - panel.offsetWidth / 2;
        panel.style.left = Math.max(0, Math.min(left, block.width - panel.offsetWidth)) + 'px';
      });
      }
    });
    });
  }
  };

  /**
   * Front page "Show what's near me" button (page--front.html.twig).
   *
   * Asks for the location only when tapped. With a fix better than 1 km it
   * goes to /near-me/<lat>,<lng><=50km (View tc_near_me). If location is
   * refused, takes longer than 10 seconds or is too rough, it stays on the
   * page and says why in the status line under the button.
   */
  Drupal.behaviors.townscanadaNearMe = {
    attach: function (context) {
      once('tc-near-me', '[data-tc-near-me]', context).forEach(function (button) {
        var status = button.parentNode.querySelector('.tc-near-me-status');
        var say = function (text) {
          if (status) {
            status.textContent = text;
          }
        };

        button.addEventListener('click', function () {
          button.disabled = true;
          say(Drupal.t('Finding where you are…'));

          locate({enableHighAccuracy: false, timeout: 10000, maximumAge: 300000}, function (position) {
            var c = position.coords;
            if (c.accuracy > 1000) {
              button.disabled = false;
              say(Drupal.t('Your location is too rough to find places near you. Try again, or search for a town above.'));
              return;
            }
            window.location.href = Drupal.url('near-me/' + c.latitude.toFixed(4) + ',' + c.longitude.toFixed(4) + encodeURIComponent('<=50km'));
          }, function (error) {
            button.disabled = false;
            say(error.code === 0
              ? Drupal.t('This browser can\'t share your location. You can still search for a town above.')
              : Drupal.t('We couldn\'t get your location. You can still search for a town above.'));
          });
        });
      });
    }
  };

  /**
   * Focus outline only after keyboard use (style.css, "Focus
   * accessibility"). Safari doesn't give a button or link focus when it is
   * clicked, so when a script moves focus a moment later (Bootstrap putting
   * focus back on the search button after its window closes, the trip
   * arrows) Safari treats it as keyboard focus and shows the outline. A
   * click or tap adds .tc-pointer to <html>, which hides the outline on
   * links and buttons; any key press other than a Ctrl, Alt or Cmd shortcut
   * removes it, so keyboard users always see where they are.
   */
  Drupal.behaviors.focusSource = {
    attach: function () {
      once('focus-source', 'html').forEach(function (root) {
        document.addEventListener('pointerdown', function () {
          root.classList.add('tc-pointer');
        }, true);
        document.addEventListener('keydown', function (event) {
          if (!event.ctrlKey && !event.altKey && !event.metaKey) {
            root.classList.remove('tc-pointer');
          }
        }, true);
      });
    }
  };

  /**
   * Pull down to refresh, in the installed app only. A site opened from the
   * home screen has no browser around it, so the phone gives it no refresh
   * gesture; in Safari or Chrome the browser's own one is left alone.
   *
   * At the top of the page, a one-finger pull brings a small white circle
   * with Bootstrap's spinner (theme red) down from under the fixed header,
   * turning as it comes. Let go past 70px and the page reloads; sooner, and
   * it slides back. Nothing happens while a modal or side menu is open, or
   * when the pull starts inside something that scrolls on its own.
   * Bootstrap classes only: its place under the header (--header-h), its
   * layer (490: under the header's 500, over the side menus' 480) and the
   * pull itself are set here as the finger moves.
   */
  Drupal.behaviors.pullToRefresh = {
    attach: function () {
      if (!installed) {
        return;
      }
      once('pull-to-refresh', 'body').forEach(function (body) {
        var THRESHOLD = 70;
        var MAX = 110;
        var HIDDEN = -48;
        var startY = null;
        var pull = 0;
        var refreshing = false;

        var circle = document.createElement('div');
        circle.className = 'position-fixed start-50 bg-white rounded-circle shadow-sm d-flex align-items-center justify-content-center';
        circle.setAttribute('aria-hidden', 'true');
        circle.style.cssText = 'top: var(--header-h, 6rem); width: 2.5rem; height: 2.5rem; z-index: 490; opacity: 0; pointer-events: none;';
        var spinner = document.createElement('span');
        spinner.className = 'spinner-border spinner-border-sm text-primary';
        circle.appendChild(spinner);
        body.appendChild(circle);

        function place(animate) {
          circle.style.transition = animate ? 'transform 0.2s, opacity 0.2s' : 'none';
          circle.style.opacity = String(Math.min(1, pull / THRESHOLD));
          circle.style.transform = 'translate(-50%, ' + (HIDDEN + pull) + 'px)';
          if (!refreshing) {
            spinner.style.animation = 'none';
            spinner.style.transform = 'rotate(' + Math.round(pull * 4) + 'deg)';
          }
        }

        function slideBack() {
          startY = null;
          pull = 0;
          place(true);
        }

        // Something between the touch and the page that scrolls on its own
        // (a map, a scrolling list): the pull belongs to it.
        function scrollsItself(element) {
          for (; element && element !== body; element = element.parentElement) {
            var overflow = window.getComputedStyle(element).overflowY;
            if ((overflow === 'auto' || overflow === 'scroll') && element.scrollHeight > element.clientHeight) {
              return true;
            }
          }
          return false;
        }

        function blocked(target) {
          return body.classList.contains('modal-open')
            || document.querySelector('.offcanvas.show, .offcanvas.showing')
            || scrollsItself(target);
        }

        place(false);

        document.addEventListener('touchstart', function (event) {
          startY = null;
          if (refreshing || event.touches.length !== 1 || window.scrollY > 0 || blocked(event.target)) {
            return;
          }
          startY = event.touches[0].clientY;
          pull = 0;
        }, { passive: true });

        document.addEventListener('touchmove', function (event) {
          if (startY === null) {
            return;
          }
          if (event.touches.length !== 1 || window.scrollY > 0) {
            slideBack();
            return;
          }
          pull = Math.max(0, Math.min(MAX, (event.touches[0].clientY - startY) * 0.5));
          place(false);
        }, { passive: true });

        document.addEventListener('touchend', function () {
          if (startY === null) {
            return;
          }
          startY = null;
          if (pull < THRESHOLD) {
            slideBack();
            return;
          }
          refreshing = true;
          pull = THRESHOLD;
          place(true);
          spinner.style.transform = '';
          spinner.style.animation = '';
          window.location.reload();
        }, { passive: true });

        document.addEventListener('touchcancel', function () {
          if (startY !== null) {
            slideBack();
          }
        }, { passive: true });
      });
    }
  };

  /**
   * Account form: switching Private account off opens the "Make your
   * account public?" pop-up (#tc-go-public). helper_module's
   * ProfilePrivacyHelper adds it only while it is needed: the member's own
   * private account, not confirmed in the last 10 minutes. Cancel, the
   * close button or Esc switch Private account back on. Make public (or
   * Enter in the Password box) sends the password to /user/confirm/check
   * (ConfirmIdentityController); when it's right the form saves, otherwise
   * the message shows under the Password box and the pop-up stays open.
   */
  Drupal.behaviors.townscanadaGoPublic = {
    attach: function (context) {
      once('tc-go-public', '[data-tc-go-public]', context).forEach(function (modalEl) {
        var form = modalEl.closest('form');
        var box = form && form.querySelector('input[name="field_private_account[value]"]');
        var save = form && form.querySelector('[data-drupal-selector="edit-submit"]');
        var ok = modalEl.querySelector('[data-tc-go-public-ok]');
        var password = modalEl.querySelector('[data-tc-go-public-pass]');
        var feedback = modalEl.querySelector('[data-tc-go-public-feedback]');
        var checkUrl = modalEl.getAttribute('data-tc-go-public-check');
        if (!box || !save || !ok || !password || !feedback || !checkUrl || !window.bootstrap) {
          return;
        }
        var modal = bootstrap.Modal.getOrCreateInstance(modalEl);
        var saving = false;
        var fallback = Drupal.t('Your password can’t be checked right now. Try again later.');

        function clearError() {
          password.classList.remove('is-invalid');
          feedback.textContent = '';
        }

        function showError(message) {
          password.classList.add('is-invalid');
          // The message is the site's own text from the check (it may hold
          // a "reset your password" link).
          feedback.innerHTML = message;
          password.focus();
          password.select();
        }

        box.addEventListener('change', function () {
          if (!box.checked) {
            modal.show();
          }
        });
        modalEl.querySelectorAll('[data-tc-go-public-cancel]').forEach(function (button) {
          button.addEventListener('click', function () {
            modal.hide();
          });
        });
        modalEl.addEventListener('hidden.bs.modal', function () {
          if (!saving) {
            box.checked = true;
            password.value = '';
            clearError();
          }
        });
        modalEl.addEventListener('shown.bs.modal', function () {
          password.focus();
        });
        password.addEventListener('input', clearError);
        password.addEventListener('keydown', function (event) {
          if (event.key === 'Enter') {
            event.preventDefault();
            ok.click();
          }
        });

        ok.addEventListener('click', function () {
          if (ok.disabled) {
            return;
          }
          ok.disabled = true;
          fetch(checkUrl, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({ password: password.value })
          })
            .then(function (response) {
              return response.json();
            })
            .then(function (result) {
              if (result && result.ok) {
                saving = true;
                password.value = '';
                form.requestSubmit(save);
                return;
              }
              showError(result && result.message ? result.message : fallback);
            })
            .catch(function () {
              showError(fallback);
            })
            .finally(function () {
              if (!saving) {
                ok.disabled = false;
              }
            });
        });
      });
    }
  };

  /**
   * Notifications: shows the unread count (views-view--tc-notifications--
   * block-2.html.twig, printed hidden in the account menu) on the header's
   * Account menu button and in the Notifications accordion's heading.
   * Opening the accordion marks everything as read (POST
   * /user/notifications/seen, helper_module's NotificationController) and
   * takes both counts away; if that fails, they stay.
   */
  Drupal.behaviors.townscanadaNotifications = {
    attach: function (context) {
      once('tc-notifications', '[data-tc-notifications-count]', context).forEach(function (source) {
        var button = document.querySelector('.site-header [data-bs-target="#offcanvasRight"]');
        var slot = document.querySelector('[data-tc-notifications-slot]');
        var panel = document.getElementById('tc-notifications-panel');
        var busy = false;
        var done = false;
        if (!button || !slot || !panel) {
          return;
        }

        function badge() {
          var copy = document.createElement('span');
          copy.className = 'badge rounded-pill text-bg-primary';
          copy.innerHTML = source.innerHTML;
          return copy;
        }

        var onHeader = badge();
        onHeader.id = 'tc-notifications-count';
        onHeader.classList.add('position-absolute', 'top-0', 'start-100', 'translate-middle');
        button.classList.add('position-relative');
        button.setAttribute('aria-describedby', onHeader.id);
        button.appendChild(onHeader);
        var onHeading = badge();
        slot.appendChild(onHeading);

        panel.addEventListener('show.bs.collapse', function () {
          if (busy || done) {
            return;
          }
          busy = true;
          fetch(source.getAttribute('data-tc-token-url'), { credentials: 'same-origin' })
            .then(function (response) {
              if (!response.ok) {
                throw new Error('token');
              }
              return response.text();
            })
            .then(function (token) {
              return fetch(source.getAttribute('data-tc-seen-url'), {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'X-CSRF-Token': token, 'Accept': 'application/json' }
              });
            })
            .then(function (response) {
              if (response.ok) {
                done = true;
                onHeader.remove();
                onHeading.remove();
                button.removeAttribute('aria-describedby');
              }
            })
            .catch(function () {})
            .finally(function () {
              busy = false;
            });
        });
      });
    }
  };

  /**
   * Check in button on listing and point of interest pages (node--listing--
   * full.html.twig, node--point-of-interest--full.html.twig), in the
   * installed app only. In a browser js/get-app.js opens "Get the app"
   * instead (data-app-only), and no location is asked for.
   *
   * Member: each tap asks for a new, precise location and sends it to
   * /check-in/<node> (helper_module's CheckInController), which decides and
   * answers with the message shown under the button. Visitor: opens the login window, which comes back to
   * this page. The location is only passed on, never kept or logged.
   */
  Drupal.behaviors.townscanadaCheckIn = {
    attach: function (context) {
      if (!installed) {
        return;
      }
      once('tc-check-in', '[data-tc-check-in]', context).forEach(function (box) {
        var button = box.querySelector('[data-app-only]');
        var status = box.querySelector('[role="status"]');
        var login = box.querySelector('[data-bs-target="#loginModal"]');
        var busy = false;
        if (!button || !status) {
          return;
        }
        if (login) {
          button.addEventListener('click', function () {
            login.click();
          });
          return;
        }

        // Not the disabled attribute: that would take keyboard focus away.
        function setBusy(on) {
          busy = on;
          button.classList.toggle('disabled', on);
          button.setAttribute('aria-disabled', String(on));
        }

        function finish(text) {
          setBusy(false);
          status.textContent = text;
        }

        function send(position) {
          var sent = false;
          status.textContent = Drupal.t('Checking you in…');
          fetch(box.getAttribute('data-tc-token-url'), { credentials: 'same-origin', cache: 'no-store' })
            .then(function (response) {
              if (!response.ok) {
                throw new Error('token');
              }
              return response.text();
            })
            .then(function (token) {
              sent = true;
              return fetch(box.getAttribute('data-tc-check-in'), {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-CSRF-Token': token },
                body: JSON.stringify({
                  latitude: position.coords.latitude,
                  longitude: position.coords.longitude,
                  accuracy: position.coords.accuracy
                })
              });
            })
            .then(function (response) {
              return response.json().catch(function () {
                return null;
              }).then(function (result) {
                if (result && result.status && result.message) {
                  finish(result.message);
                }
                else if (response.status === 403) {
                  // Drupal's own refusal has no status: logged out, or a
                  // missing or wrong token.
                  finish(Drupal.t('You\'re not checked in. You may be logged out: log in or reload this page, then try again.'));
                }
                else {
                  throw new Error('answer');
                }
              });
            })
            .catch(function () {
              finish(sent
                ? Drupal.t('We couldn\'t tell if your check-in was saved. Please try again.')
                : Drupal.t('We couldn\'t reach Towns Canada, so nothing was sent. Please try again.'));
            });
        }

        button.addEventListener('click', function () {
          if (busy) {
            return;
          }
          setBusy(true);
          status.textContent = Drupal.t('Finding where you are…');
          locate({ enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }, send, function (error) {
            if (error.code === 1) {
              finish(Drupal.t('Location is turned off for Towns Canada, so nothing was sent. Allow it in your phone\'s settings, then try again.'));
            }
            else if (error.code === 3) {
              finish(Drupal.t('Finding your location took too long, so nothing was sent. Please try again.'));
            }
            else {
              finish(Drupal.t('Your location isn\'t available right now, so nothing was sent. Please try again.'));
            }
          });
        });
      });
    }
  };

})(Drupal, once);
