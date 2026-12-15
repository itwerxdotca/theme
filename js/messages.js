/**
 * @file
 * Status messages: fading and closing.
 *
 * Drupal's messages are Bootstrap alerts inside [data-drupal-messages]
 * (the Bootstrap base theme's alert component, and its Drupal.theme.message
 * for messages added without a reload). Their colours are in style.css
 * (:root, the --bs-*-text-emphasis / -bg-subtle / -border-subtle variables).
 *
 * - Status messages (.alert-success) fade out after 10 seconds.
 * - Errors, warnings and info stay until they are closed.
 * - Any message closes with its X (Bootstrap's data-bs-dismiss="alert", no
 *   code here) or with a click anywhere outside the messages.
 *
 * Closing uses Bootstrap's Alert: it removes .show, so .fade fades the
 * message out, then removes it. Messages added later without a reload
 * (Drupal.Message, for example after an AJAX request) get no behaviors from
 * Drupal, so a MutationObserver picks them up.
 */
(function (Drupal, once) {
  'use strict';

  var MESSAGE = '[data-drupal-messages] .alert';
  var STATUS_DELAY = 10000;

  function close(alert) {
    if (alert.isConnected) {
      window.bootstrap.Alert.getOrCreateInstance(alert).close();
    }
  }

  // Starts the 10-second timer on each new status message in root.
  function setUp(root) {
    var alerts = Array.prototype.slice.call(root.querySelectorAll(MESSAGE));
    if (root.matches && root.matches(MESSAGE)) {
      alerts.push(root);
    }
    once('tc-message', alerts).forEach(function (alert) {
      if (alert.classList.contains('alert-success')) {
        window.setTimeout(function () {
          close(alert);
        }, STATUS_DELAY);
      }
    });
  }

  Drupal.behaviors.tcMessages = {
    attach: function () {
      once('tc-messages', 'html').forEach(function () {
        setUp(document);

        new MutationObserver(function (mutations) {
          mutations.forEach(function (mutation) {
            mutation.addedNodes.forEach(function (node) {
              if (node.nodeType === Node.ELEMENT_NODE) {
                setUp(node);
              }
            });
          });
        }).observe(document.body, { childList: true, subtree: true });

        document.addEventListener('click', function (event) {
          if (event.target.closest(MESSAGE)) {
            return;
          }
          document.querySelectorAll(MESSAGE).forEach(close);
        });
      });
    }
  };
})(Drupal, once);
