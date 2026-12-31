((Drupal, once) => {
  Drupal.behaviors.tclogin = {
    attach: function (context) {
      once('tcloginModal', '#loginModal', context).forEach(modal => {
        const myModal = new bootstrap.Modal(modal);

        // Helper to load form via AJAX into the correct tab
        function loadForm(tabName) {
          const tabPane = modal.querySelector(`#${tabName}`);
          if (!tabPane) return;

          // Optionally skip reloading if already loaded (for the same
          // destination; see the trigger handler below):
          if (tabPane.dataset.loaded === "1" && tabPane.dataset.destination === (modal.dataset.destination || "")) return;

          // Show spinner
          tabPane.innerHTML = '<div class="ajax-form-loading text-center py-5"><div class="spinner-border"></div></div>';

          const ajaxSettings = {
            // With a destination, Drupal's login and register forms send the
            // user back there afterwards instead of to their account page.
            url: Drupal.url('modal/tclogin/' + tabName) + (modal.dataset.destination ? '?destination=' + encodeURIComponent(modal.dataset.destination) : ''),
            base: tabPane,
            progress: { type: 'throbber' },
            // Drupal runs every command in the reply, in order: the page
            // settings and scripts first, then the form. The settings hold
            // the key Antibot needs to unlock the form; without it, Register
            // and Forgot Password always ended on "Submission failed".
            success: function(response, status) {
              const commands = Object.values(response || {}).map(command =>
                command.command === 'insert' && command.selector === `#${tabName}`
                  ? Object.assign({}, command, { method: 'html' })
                  : command
              );
              return Drupal.Ajax.prototype.success.call(this, commands, status).then(() => {
                tabPane.dataset.loaded = "1";
                tabPane.dataset.destination = modal.dataset.destination || "";
              });
            },
            error: function(xhr, status, error) {
              tabPane.innerHTML = '<p>An error occurred. Please try again.</p>';
            }
          };
          Drupal.ajax(ajaxSettings).execute();
        }

        // On modal show, load the login form by default
        modal.addEventListener('shown.bs.modal', function () {
          loadForm('login');
        });

        // Tab switching logic for AJAX forms
        modal.querySelectorAll('[data-bs-toggle="tab"]').forEach(tabBtn => {
          tabBtn.addEventListener('shown.bs.tab', function (e) {
            const target = this.getAttribute('data-bs-target').replace('#', '');
            loadForm(target);
          });
        });

        // Open modal from any trigger
        document.querySelectorAll('[data-bs-target="#loginModal"]').forEach(openModalButton => {
          openModalButton.addEventListener('click', (e) => {
            e.preventDefault();
            // A trigger with data-login-destination (the Bucket list button
            // for visitors) brings the user back to that page after logging
            // in or registering; other triggers keep Drupal's default.
            modal.dataset.destination = openModalButton.dataset.loginDestination || "";
            myModal.show();
          });
        });

        // A trigger with data-login-autoopen (the Trips and Bucket list
        // prompts for visitors) opens the modal as soon as the page loads,
        // with the same destination a click would give.
        const autoOpenButton = document.querySelector('[data-bs-target="#loginModal"][data-login-autoopen]');
        if (autoOpenButton) {
          modal.dataset.destination = autoOpenButton.dataset.loginDestination || "";
          myModal.show();
        }
      });
    }
  };
})(Drupal, once);
