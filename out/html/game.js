(function() {
  var game;
  var ui;

  var DateOptions = {hour: 'numeric',
                 minute: 'numeric',
                 second: 'numeric',
                 year: 'numeric',
                 month: 'short',
                 day: 'numeric' };


  // ===== Effect previews: hover a choice to see what it does =====
  // BEGIN effect-preview
  // Class-support changes are damped to ~35% each month by the game (see post_event.scene.dry, DAMP).
  var VOTE_DAMP = 0.35;
  var EP_CLASSES = {workers: 'workers', unemployed: 'the unemployed', new_middle: 'the new middle class',
                    old_middle: 'the old middle class', rural: 'rural voters', catholics: 'Catholics'};
  var EP_PARTIES = {kpd: 'KPD', spd: 'SPD', z: 'Center', ddp: 'DDP', dvp: 'DVP', dnvp: 'DNVP',
                    nsdap: 'NSDAP', other: 'minor parties'};
  var EP_LABELS = {
    comintern: ['Comintern confidence', 1], united_front: ['United front with SPD workers', 1],
    spd_relation: ['Relations with SPD leaders', 1], union_influence: ['Trade-union influence', 1],
    cells: ['Factory cells', 1], repression: ['State repression', -1], resistance: ['Anti-fascist preparedness', 1],
    revolutionary_mood: ['Revolutionary mood', 0], resources: ['Resources', 1], rfb_strength: ['RFB strength', 0],
    rfb_militancy: ['RFB militancy', 0], party_members: ['Party members (thousands)', 1],
    strife: ['Street violence', -1], sa_strength: ['SA strength', -1],
    ultraleft_strength: ['Ultra-left faction strength', 0], left_kpd_strength: ['Thälmann-left strength', 0],
    mittel_strength: ['Mittelgruppe strength', 0], right_kpd_strength: ['Right-opposition strength', 0],
    ultraleft_dissent: ['Ultra-left dissent', -1], left_kpd_dissent: ['Thälmann-left dissent', -1],
    mittel_dissent: ['Mittelgruppe dissent', -1], right_kpd_dissent: ['Right-opposition dissent', -1],
    inflation: ['Inflation', 0], unemployed: ['Unemployment', -1]
  };
  var EP_FLAGS = {
    social_fascism: {1: 'Adopts the "social fascism" line', 0: 'Rejects the "social fascism" line'},
    thalmann_leader: {1: 'Thälmann leads the party', 0: 'Thälmann is removed as leader'},
    rfb_founded: {1: 'Founds the RFB'}, rfb_banned: {1: 'The RFB is banned'},
    general_strike_called: {1: 'Calls a general strike'}
  };
  var EP_UNSAFE = /\bthis\b|\bwindow\b|\bdocument\b|\bengine\b|\blocalStorage\b/;

  function epFormat(n) {
    var a = Math.abs(n);
    var t = (a >= 10 || Math.abs(a - Math.round(a)) < 0.05) ? String(Math.round(a)) : a.toFixed(1);
    return (n < 0 ? '\u2212' : '+') + t;
  }

  // returns [{text, kind}] where kind is 'good', 'bad' or 'neutral'
  function computeEffects(engine, sceneId) {
    var scene = engine.game.scenes[sceneId];
    if (!scene || !scene.onArrival || !scene.onArrival.length) { return []; }
    var Q = engine.state.qualities, copy = {}, k;
    for (k in Q) { copy[k] = Q[k]; }
    var st = Object.create(engine.state);
    st.qualities = copy;
    var ctx = {};
    for (var i = 0; i < scene.onArrival.length; i++) {
      var fn = scene.onArrival[i];
      if (fn.source && EP_UNSAFE.test(fn.source)) { return []; }
      try { fn.call(ctx, st, copy); } catch (e) { /* ignore */ }
    }
    var out = [];
    for (k in copy) {
      var before = Q[k], after = copy[k];
      if (before === after) { continue; }
      var m;
      if (EP_FLAGS[k] && EP_FLAGS[k][after] !== undefined && before !== after) {
        out.push({text: EP_FLAGS[k][after], kind: 'neutral', w: 5});
        continue;
      }
      if (typeof after !== 'number' || (before !== undefined && typeof before !== 'number')) { continue; }
      var d = after - (before || 0);
      if (Math.abs(d) < 0.005) { continue; }
      if ((m = /^(workers|unemployed|new_middle|old_middle|rural|catholics)_(kpd|spd|z|ddp|dvp|dnvp|nsdap|other)$/.exec(k))) {
        var dd = d * VOTE_DAMP;
        if (Math.abs(dd) < 0.05) { continue; }
        var party = m[2], kind = 'neutral';
        if (party === 'kpd') { kind = dd > 0 ? 'good' : 'bad'; }
        else if (party === 'nsdap' || party === 'dnvp') { kind = dd > 0 ? 'bad' : 'good'; }
        out.push({text: epFormat(dd) + ' ' + EP_PARTIES[party] + ' support among ' + EP_CLASSES[m[1]] + ' (approx.)', kind: kind, w: 2});
        continue;
      }
      var lab = EP_LABELS[k];
      if (!lab) { continue; }
      var dir = lab[1], kind2 = 'neutral';
      if (dir !== 0) { kind2 = (d * dir > 0) ? 'good' : 'bad'; }
      var val = (k === 'rfb_militancy') ? d * 100 : d;
      out.push({text: lab[0] + ' ' + epFormat(val), kind: kind2, w: 1});
    }
    out.sort(function(a, b) { return b.w - a.w; });
    return out;
  }
  // END effect-preview

  function setupEffectTooltips(dendryUI) {
    var tip = document.createElement('div');
    tip.id = 'effect-tooltip';
    tip.style.display = 'none';
    document.body.appendChild(tip);
    var lastChoices = [];

    var orig = dendryUI.displayChoices;
    dendryUI.displayChoices = function(choices) {
      lastChoices = choices || [];
      hide();
      return orig.apply(this, arguments);
    };

    function hide() { tip.style.display = 'none'; }
    function place(ev) {
      var pad = 16, w = tip.offsetWidth, h = tip.offsetHeight;
      var x = ev.clientX + pad, y = ev.clientY + pad + 2;
      if (x + w > window.innerWidth - 8) { x = ev.clientX - w - pad; }
      if (y + h > window.innerHeight - 8) { y = ev.clientY - h - pad; }
      tip.style.left = Math.max(4, x) + 'px';
      tip.style.top = Math.max(4, y) + 'px';
    }
    function choiceFor(target) {
      var a = target.closest ? target.closest('ul.choices a[data-choice]') : null;
      if (!a) { return null; }
      return lastChoices[parseInt(a.getAttribute('data-choice'), 10)] || null;
    }
    document.addEventListener('mouseover', function(ev) {
      var choice = choiceFor(ev.target);
      if (!choice) { return; }
      var effects;
      try { effects = computeEffects(dendryUI.dendryEngine, choice.id); } catch (e) { effects = []; }
      if (!effects.length) { hide(); return; }
      tip.innerHTML = '';
      var title = document.createElement('div');
      title.className = 'ep-title';
      title.textContent = 'Effects';
      tip.appendChild(title);
      effects.slice(0, 10).forEach(function(e) {
        var row = document.createElement('div');
        row.className = 'ep-row ep-' + e.kind;
        row.textContent = e.text;
        tip.appendChild(row);
      });
      tip.style.display = 'block';
      place(ev);
    });
    document.addEventListener('mousemove', function(ev) {
      if (tip.style.display !== 'none') { place(ev); }
    });
    document.addEventListener('mouseout', function(ev) {
      if (choiceFor(ev.target)) { hide(); }
    });
    document.addEventListener('click', hide);
  }

  var main = function(dendryUI) {
    ui = dendryUI;
    game = ui.game;

    // Add your custom code here.
    try { setupEffectTooltips(dendryUI); } catch (err) { console.log('tooltip setup failed', err); }
  };

  var TITLE = "Social Democracy: An Alternate History" + '_' + "Autumn Chen";

  // the url is a link to game.json
  // test url: https://aucchen.github.io/social_democracy_mods/v0.1.json
  // TODO; 
  window.loadMod = function(url) {
      ui.loadGame(url);
  };

  window.loadGerman = function() {
      ui.loadGame('game-de.json');
      dendryUI.language = "de";
      localStorage[game.title + '_language'] = "de";
      var text_label_map_ids = {
          // top-level
          'main_tab': "Haupt",
          'politics_tab': "Politik",
          'paramilitary_tab': "Militär",
          'poll_tab': "Wahl",
          'stats-link': "Bibliothek",
          'save-link': "Speichern/Laden",
          'options-link': "Einstellungen",
          // options
          "currently_playing_text": "Momentan spielt:",
          "music_header_text": "Musik",
          "next_song_text": "Nächstes Lied",
          "settings_text": "Einstellung",
          "backgrounds_text": "Hintergründe:",
          "event_images_text": "Ereignisbilder:",
          "animations_text": "Animationen:",
          "music_text": "Musik:",
          "color_scheme_text": "Farbschema:",
          "light_mode_label": "Hell",
          "dark_mode_label": "Dunkel",
          "font_size_text": "Schriftgröße:",
          "decrease_font_button": "- verkleinern",
          "increase_font_button": "+ vergrößern",
          // save/load menu
          "import_save_label": "Importiere Speicherstand:"
      };
      var text_label_map_classes = {
          //"save_button":"Speichern",
          "delete_button": "Löschen",
          "export_button": "Exportieren",
          "load_button": "Laden",
          "label_on": "An",
          "label_off": "Aus",
          "close_button": "Schließen"
      }
      for (var elementId in text_label_map_ids) {
          document.getElementById(elementId).textContent = text_label_map_ids[elementId];
      }
      for (var className in text_label_map_classes) {
          for (var element of document.getElementsByClassName(className)) {
              element.textContent = text_label_map_classes[className];
          }
      }
  };

  window.loadEnglish = function() {
      ui.loadGame('game.json');
      dendryUI.language = "en";
      localStorage[game.title + '_language'] = "en";
      var text_label_map_ids = {
          // top-level
          'main_tab': "Main",
          'politics_tab': "Politics",
          'paramilitary_tab': "Defense",
          'poll_tab': "Polls",
          'stats-link': "Library",
          'save-link': "Save/Load",
          'options-link': "Options",
          // options
          "currently_playing_text": "Currently playing:",
          "music_header_text": "Music",
          "next_song_text": "Next song",
          "settings_text": "Settings",
          "backgrounds_text": "Backgrounds:",
          "event_images_text": "Event images:",
          "animations_text": "Animations:",
          "music_text": "Music:",
          "color_scheme_text": "Color scheme:",
          "light_mode_label": "Light mode",
          "dark_mode_label": "Dark mode",
          "font_size_text": "Font size:",
          "decrease_font_button": "- decrease",
          "increase_font_button": "+ increase",
          // save/load menu
          "import_save_label": "Import save file:"
      };
      var text_label_map_classes = {
          //"save_button":"Save",
          "delete_button": "Delete",
          "export_button": "Export",
          "load_button": "Load",
          "label_on": "On",
          "label_off": "Off",
          "close_button": "Close"
      }
      for (var elementId in text_label_map_ids) {
          document.getElementById(elementId).textContent = text_label_map_ids[elementId];
      }
      for (var className in text_label_map_classes) {
          for (var element of document.getElementsByClassName(className)) {
              element.textContent = text_label_map_classes[className];
          }
      }
  };

  // save/load buttons
  window.updateSaveButtons = function() {
      if (window.dendryUI.language && window.dendryUI.language == "de") {
          for (var element of document.getElementsByClassName("save_button")) {
              if (element.textContent == "Save") {
                  element.textContent = "Speichern";
              } else if (element.textContent == "Load") {
                  element.textContent = "Laden";
              }
          } 
      }
      else {
          for (var element of document.getElementsByClassName("save_button")) {
              if (element.textContent == "Speichern") {
                  element.textContent = "Save";
              } else if (element.textContent == "Laden") {
                  element.textContent = "Load";
              }
          }
      }
  };

  window.onSave = function() {
      window.updateSaveButtons();
  };

  window.onPopulateSaveSlots = function() {
      window.updateSaveButtons();
  };

  window.showStats = function() {
    if (window.dendryUI.dendryEngine.state.sceneId.startsWith('library')) {
        window.dendryUI.dendryEngine.goToScene('backSpecialScene');
    } else {
        window.dendryUI.dendryEngine.goToScene('library');
    }
  };

  window.showMods = function() {
    window.hideOptions();
    if (window.dendryUI.dendryEngine.state.sceneId.startsWith('mod_loader')) {
        window.dendryUI.dendryEngine.goToScene('backSpecialScene');
    } else {
        window.dendryUI.dendryEngine.goToScene('mod_loader');
    }
  };

  // TODO: update audio displays
  window.updateAudio = function(song) {
      var now_playing = document.getElementById('currently_playing');
      if (song) {
          var a = song.split('/');
          now_playing.textContent = a[a.length-1];
      } else {
          var s = window.dendryUI.currentAudioURL;
          var a = s.split('/');
          now_playing.textContent = a[a.length-1];
      }
  };

  // sets the volume
  window.setVolume = function(volume) {
      if (window.dendryUI.currentAudio) {
          window.dendryUI.volume = volume/100;
          window.dendryUI.currentAudio.volume = volume/100;
      }
  };

  // go to the next song - this just sets the time to 9999 lol.
  window.shuffle = function() {
      if (window.dendryUI.currentAudio) {
          window.dendryUI.currentAudio.currentTime = 9999;
      }
  };

  // toggles pause or play of music
  window.togglePausePlay = function() {
      if (window.dendryUI.currentAudio) {
          if (window.dendryUI.currentAudio.paused) {
            window.dendryUI.currentAudio.play();
            document.getElementById('pause-button-image').style.display = "inline";
            document.getElementById('play-button-image').style.display = "none";
            document.getElementById('pause-button');
            document.getElementById('pause-button-text').textContent = "Pause";
          } else {
            window.dendryUI.currentAudio.pause();
            document.getElementById('play-button-image').style.display = "inline";
            document.getElementById('pause-button-image').style.display = "none";
            document.getElementById('pause-button-text').textContent = "Play";
          }
      }
  };
  
  window.showOptions = function() {
      var save_element = document.getElementById('options');
      window.populateOptions();
      save_element.style.display = "block";
      if (!save_element.onclick) {
          save_element.onclick = function(evt) {
              var target = evt.target;
              var save_element = document.getElementById('options');
              if (target == save_element) {
                  window.hideOptions();
              }
          };
      }
  };

  window.hideOptions = function() {
      var save_element = document.getElementById('options');
      save_element.style.display = "none";
  };

  window.disableBg = function() {
      window.dendryUI.disable_bg = true;
      document.body.style.backgroundImage = 'none';
      window.dendryUI.saveSettings();
  };

  window.enableBg = function() {
      window.dendryUI.disable_bg = false;
      window.dendryUI.setBg(window.dendryUI.dendryEngine.state.bg);
      window.dendryUI.saveSettings();
  };

  window.disableAnimate = function() {
      window.dendryUI.animate = false;
      window.dendryUI.saveSettings();
  };

  window.enableAnimate = function() {
      window.dendryUI.animate = true;
      window.dendryUI.saveSettings();
  };

  window.disableAnimateBg = function() {
      window.dendryUI.animate_bg = false;
      window.dendryUI.saveSettings();
  };

  window.enableAnimateBg = function() {
      window.dendryUI.animate_bg = true;
      window.dendryUI.saveSettings();
  };

  window.disableAudio = function() {
      window.dendryUI.toggle_audio(false);
      window.dendryUI.saveSettings();
  };

  window.enableAudio = function() {
      window.dendryUI.toggle_audio(true);
      window.dendryUI.saveSettings();
  };

  window.enableImages = function() {
      window.dendryUI.show_portraits = true;
      window.dendryUI.saveSettings();
  };

  window.disableImages = function() {
      window.dendryUI.show_portraits = false;
      window.dendryUI.saveSettings();
  };

  window.enableLightMode = function() {
      window.dendryUI.dark_mode = false;
      document.body.classList.remove('dark-mode');
      window.dendryUI.saveSettings();
  };
  window.enableDarkMode = function() {
      window.dendryUI.dark_mode = true;
      document.body.classList.add('dark-mode');
      window.dendryUI.saveSettings();
  };

  // populates the checkboxes in the options view
  window.populateOptions = function() {
    var disable_bg = window.dendryUI.disable_bg;
    var animate = window.dendryUI.animate;
    var disable_audio = window.dendryUI.disable_audio;
    var show_portraits = window.dendryUI.show_portraits;
    if (disable_bg) {
        $('#backgrounds_no')[0].checked = true;
    } else {
        $('#backgrounds_yes')[0].checked = true;
    }
    if (animate) {
        $('#animate_yes')[0].checked = true;
    } else {
        $('#animate_no')[0].checked = true;
    }
    if (disable_audio) {
        $('#audio_no')[0].checked = true;
    } else {
        $('#audio_yes')[0].checked = true;
    }
    if (show_portraits) {
        $('#images_yes')[0].checked = true;
    } else {
        $('#images_no')[0].checked = true;
    }
    if (window.dendryUI.dark_mode) {
        $('#dark_mode')[0].checked = true;
    } else {
        $('#light_mode')[0].checked = true;
    }
    if (window.dendryUI.language) {
        if (window.dendryUI.language == "de") {
            $('#german')[0].checked = true;
        } else {
            $('#english')[0].checked = true;
        }
    } else {
        $('#english')[0].checked = true;
    }
  };

  
  // This function allows you to modify the text before it's displayed.
  // E.g. wrapping chat-like messages in spans.
  window.displayText = function(text) {
      return text;
  };

  // This function allows you to do something in response to signals.
  window.handleSignal = function(signal, event, scene_id) {
  };
  
  // This function runs on a new page. Right now, this auto-saves.
  window.onNewPage = function() {
    var scene = window.dendryUI.dendryEngine.state.sceneId;
    if (scene != 'root' && !window.justLoaded) {
        window.dendryUI.autosave();
    }
    if (window.justLoaded) {
        window.justLoaded = false;
    }
  };

  // TODO: have some code for tabbed sidebar browsing.
  window.updateSidebar = function() {
      $('#qualities').empty();
      var scene = dendryUI.game.scenes[window.statusTab];
      dendryUI.dendryEngine._runActions(scene.onArrival);
      var displayContent = dendryUI.dendryEngine._makeDisplayContent(scene.content, true);
      $('#qualities').append(dendryUI.contentToHTML.convert(displayContent));
  };

  window.changeTab = function(newTab, tabId) {
      if (tabId == 'poll_tab' && dendryUI.dendryEngine.state.qualities.historical_mode) {
          window.alert('Polls are not available in historical mode.');
          return;
      }
      var tabButton = document.getElementById(tabId);
      var tabButtons = document.getElementsByClassName('tab_button');
      for (i = 0; i < tabButtons.length; i++) {
        tabButtons[i].className = tabButtons[i].className.replace(' active', '');
      }
      tabButton.className += ' active';
      window.statusTab = newTab;
      window.updateSidebar();
  };

  window.onDisplayContent = function() {
      window.updateSidebar();
  };

  /*
   * This function copied from the code for Infinite Space Battle Simulator
   *
   * quality - a number between max and min
   * qualityName - the name of the quality
   * max and min - numbers
   * colors - if true/1, will use some color scheme - green to yellow to red for high to low
   * */
  window.generateBar = function(quality, qualityName, max, min, colors) {
      var bar = document.createElement('div');
      bar.className = 'bar';
      var value = document.createElement('div');
      value.className = 'barValue';
      var width = (quality - min)/(max - min);
      if (width > 1) {
          width = 1;
      } else if (width < 0) {
          width = 0;
      }
      value.style.width = Math.round(width*100) + '%';
      if (colors) {
          value.style.backgroundColor = window.probToColor(width*100);
      }
      bar.textContent = qualityName + ': ' + quality;
      if (colors) {
          bar.textContent += '/' + max;
      }
      bar.appendChild(value);
      return bar;
  };


  window.justLoaded = true;
  window.statusTab = "status";
  window.dendryModifyUI = main;
  console.log("Modifying stats: see dendryUI.dendryEngine.state.qualities");

  window.increaseFontSize = function() {
        window.dendryUI.font_size += 0.1;
        var fs = window.dendryUI.font_size;
        var sidebar_fs = fs - 0.1;
        document.getElementById("content").setAttribute("style", "font-size: " + fs + "em;");
        document.getElementById("stats_sidebar").setAttribute("style", "font-size: " + sidebar_fs + "em;");
        document.getElementById('font_size_value').textContent = window.dendryUI.font_size.toFixed(1) + "em";
        window.dendryUI.saveSettings();
  }

  window.decreaseFontSize = function() {
        window.dendryUI.font_size -= 0.1;
        var fs = window.dendryUI.font_size;
        var sidebar_fs = fs - 0.1;
        document.getElementById("content").setAttribute("style", "font-size: " + fs + "em;");
        document.getElementById("stats_sidebar").setAttribute("style", "font-size: " + sidebar_fs + "em;");
        document.getElementById('font_size_value').textContent = window.dendryUI.font_size.toFixed(1) + "em";
        window.dendryUI.saveSettings();
  }

  window.onload = function() {
    window.dendryUI.loadSettings({show_portraits: false});
    if (localStorage[game.title + '_language']) {
        if (localStorage[game.title + '_language'] == "de") {
            window.loadGerman();
        }
    }
    if (window.dendryUI.dark_mode) {
        document.body.classList.add('dark-mode');
    }
    if (window.dendryUI.font_size != 1.1) {
        var fs = window.dendryUI.font_size;
        var sidebar_fs = fs - 0.1;
        document.getElementById("content").setAttribute("style", "font-size: " + fs + "em;");
        document.getElementById("stats_sidebar").setAttribute("style", "font-size: " + sidebar_fs + "em;");
    }
    document.getElementById('font_size_value').textContent = window.dendryUI.font_size.toFixed(1) + "em";
    window.pinnedCardsDescription = "Advisor cards - actions are only usable once per 6 months.";
  };

}());
