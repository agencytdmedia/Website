/* TD Media — tiny runtime that renders the design's templates with Preact. */
(function () {
  var P = window.preact, h = P.h;
  var BOOL = { disabled: 1, checked: 1, hidden: 1, open: 1, selected: 1, readonly: 1, required: 1, autoplay: 1, muted: 1, loop: 1, controls: 1, playsinline: 1, multiple: 1, novalidate: 1, inert: 1, defer: 1, async: 1, reversed: 1 };
  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g, WHOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;

  function lookup(path, scope) {
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    var parts = path.split('.'), head = parts[0], v;
    for (var i = scope.length - 1; i >= 0; i--) {
      if (scope[i] && Object.prototype.hasOwnProperty.call(scope[i], head)) { v = scope[i][head]; break; }
    }
    for (var j = 1; j < parts.length && v != null; j++) v = v[parts[j]];
    return v;
  }
  function str(v) { return v == null || v === false ? '' : String(v); }
  function interp(s, scope) { return s.replace(HOLE, function (_, p) { return str(lookup(p, scope)); }); }

  function compileList(nodes) {
    var fns = [];
    for (var i = 0; i < nodes.length; i++) { var f = compile(nodes[i]); if (f) fns.push(f); }
    return function (scope) {
      var out = [];
      for (var k = 0; k < fns.length; k++) {
        var r = fns[k](scope);
        if (Array.isArray(r)) { for (var m = 0; m < r.length; m++) if (r[m] != null) out.push(r[m]); }
        else if (r != null) out.push(r);
      }
      return out;
    };
  }

  function compile(node) {
    if (node.nodeType === 3) {
      var t = node.nodeValue;
      if (t.indexOf('{{') < 0) return function () { return t; };
      return function (scope) { return interp(t, scope); };
    }
    if (node.nodeType !== 1) return null;
    var tag = node.localName;
    if (tag === 'sc-if') {
      var cond = (node.getAttribute('value') || '').match(WHOLE);
      var kids = compileList(node.childNodes);
      return function (scope) { return cond && lookup(cond[1], scope) ? kids(scope) : null; };
    }
    if (tag === 'sc-for') {
      var lm = (node.getAttribute('list') || '').match(WHOLE), as = node.getAttribute('as') || 'item';
      var body = compileList(node.childNodes);
      return function (scope) {
        var list = lm ? lookup(lm[1], scope) : null, out = [];
        if (!list || !list.length) return null;
        for (var i = 0; i < list.length; i++) {
          var s = {}; s[as] = list[i]; s[as + 'Index'] = i;
          var r = body(scope.concat([s]));
          for (var k = 0; k < r.length; k++) out.push(r[k]);
        }
        return out;
      };
    }
    var attrs = [];
    for (var a = 0; a < node.attributes.length; a++) {
      var at = node.attributes[a], name = at.name, val = at.value;
      if (name.indexOf('hint-') === 0) continue;
      var wm = val.match(WHOLE);
      if (wm) attrs.push([name, 'raw', wm[1]]);
      else if (val.indexOf('{{') >= 0) attrs.push([name, 'tpl', val]);
      else attrs.push([name, 'static', (BOOL[name] && val === '') ? true : val]);
    }
    var children = compileList(tag === 'template' ? node.content.childNodes : node.childNodes);
    return function (scope) {
      var props = {};
      for (var i = 0; i < attrs.length; i++) {
        var x = attrs[i], v;
        if (x[1] === 'static') v = x[2];
        else if (x[1] === 'tpl') v = interp(x[2], scope);
        else v = lookup(x[2], scope);
        if (x[0].indexOf('on') === 0 && typeof v !== 'function') continue;
        props[x[0]] = v;
      }
      var c = children(scope);
      return h.apply(null, [tag, props].concat(c));
    };
  }

  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (u) {
    var n = typeof u === 'function' ? u(this.state, this.props) : u;
    this.state = Object.assign({}, this.state, n);
    if (this.__schedule) this.__schedule();
  };
  DCLogic.prototype.componentDidMount = function () {};
  DCLogic.prototype.componentWillUnmount = function () {};
  DCLogic.prototype.renderVals = function () { return {}; };
  window.DCLogic = DCLogic;

  window.DC = {
    mount: function (Comp) {
      var tpl = document.getElementById('dc-template'), root = document.getElementById('app');
      var fn = compileList(tpl.content.childNodes);
      var inst = new Comp({}), queued = false;
      function draw() {
        queued = false;
        var vals = inst.renderVals() || {};
        P.render(h.apply(null, [P.Fragment, null].concat(fn([vals]))), root);
      }
      inst.__schedule = function () { if (!queued) { queued = true; Promise.resolve().then(draw); } };
      draw();
      inst.componentDidMount();
      window.addEventListener('pagehide', function () { try { inst.componentWillUnmount(); } catch (e) {} });
    }
  };
})();
