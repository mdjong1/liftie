import Debug from 'debug';
import checkNames from '../checker.js';
import { summary } from '../lifts/stats.js';
import * as loaders from '../loaders.js';
import * as plugins from '../plugins.js';
import database from './database.js';
import tags from './tags.js';

const debug = Debug('liftie:data');

// A source is due once its interval has passed since the last attempt, successful or not.
// timestamp only moves on success, so without lastAttempt a failing source would be
// refetched on every 10 s wake.
export function isDue({ now, lastSuccess, lastAttempt = 0, interval, requested }) {
  const since = now - Math.max(lastSuccess, lastAttempt);
  return since > interval.inactive || (requested && since > interval.active);
}

// data structure
export default function data() {
  const // meta and data for each resort
    cache = {};

  const db = database(cache);
  const my = {};

  function fetchStatus(plugin, fetch, meta, data) {
    debug('Fetch: %s for %s', plugin, meta.id);
    meta.fetchInProgress[plugin] = true;
    meta.lastAttempt[plugin] = Date.now();
    fetch(meta, (err, response) => {
      meta.fetchInProgress[plugin] = false;
      meta.counter = 0;
      if (err) {
        // don't update data on error
        console.error('Errors when fetching %s status for:', plugin, data.id, err);
        return;
      }
      data.timestamp[plugin] = Date.now();
      data[plugin] = response;
      db.write(meta.id);
    });
  }

  function fetchStatusAll() {
    const now = Date.now();
    Object.keys(cache).forEach(id => {
      const resort = cache[id];
      const data = resort.data;
      const meta = resort.meta;
      plugins.forEach((plugin, fetch) => {
        if (meta.no?.[plugin]) {
          // skip fetching if plugin declared as disabled
          return;
        }
        if (meta.fetchInProgress[plugin]) {
          debug('Fetch in progress: %s for %s', plugin, id);
          return;
        }
        // fetch only if it's been really long time, or if it was sufficienly long time and
        // someone is interested in the latest status
        const due = isDue({
          now,
          lastSuccess: data.timestamp[plugin],
          lastAttempt: meta.lastAttempt[plugin],
          interval: fetch.interval,
          requested: resort.meta.counter > 0
        });
        if (due) {
          debug('Fetch due: %s - %s', plugin, id);
          fetchStatus(plugin, fetch, meta, data);
        }
      });
    });
  }

  function initCache(resorts) {
    Object.keys(resorts).forEach(id => {
      const resort = resorts[id];
      const info = {
        meta: resort,
        data: {
          id,
          name: resort.name,
          href: resort.url.host + resort.url.pathname,
          ll: resort.ll
        }
      };

      info.meta.counter = 0;
      info.meta.id = id;
      info.meta.fetchInProgress = {};
      info.meta.lastAttempt = {};
      info.data.timestamp = {};
      plugins.forEach(plugin => {
        info.meta.fetchInProgress[plugin] = false;
        info.data.timestamp[plugin] = 0;
      });
      cache[id] = info;
    });
  }

  function prefetch(fn) {
    db.onload(count => {
      debug('Found %d resorts in cache', count);
      Object.keys(cache).forEach(db.read);
      fetchStatusAll();
      setInterval(fetchStatusAll, 10 * 1000); // wake 6 times per minute
      fn();
    });
  }

  function getData(requestedNames, fn) {
    const names = checkNames(requestedNames, cache, my.names);
    const result = names.map(id => {
      const resort = cache[id];
      if (requestedNames) {
        // only increment counter if resort specifically requested
        resort.meta.counter += 1;
      }
      return resort.data;
    });
    process.nextTick(() => {
      fn(null, result);
    });
  }

  function getMeta(fn) {
    const result = my.names.map(id => {
      const meta = cache[id].meta;
      return {
        id: meta.id,
        name: meta.name,
        ll: meta.ll
      };
    });
    process.nextTick(() => {
      fn(null, result);
    });
  }

  function getTags() {
    return my.tags;
  }

  function getAll(nofilter) {
    return nofilter ? my.all : my.names;
  }

  function getFiltered(fn) {
    return my.names.filter(id => fn(cache[id].data));
  }

  function getStats(requestedNames) {
    const names = checkNames(requestedNames, cache, my.names);
    return summary(
      names.map(id => {
        const lifts = cache[id].data.lifts;
        return lifts?.stats;
      })
    );
  }

  function init(fn) {
    // all loaders
    loaders.load((_err, data) => {
      initCache(data);
      my.tags = tags(data);
      my.all = Object.keys(cache);
      my.names = my.all.filter(id => !data[id].no?.lifts);
      prefetch(fn);
    });
  }

  return {
    init,
    all: getAll,
    tags: getTags,
    get: getData,
    meta: getMeta,
    filtered: getFiltered,
    stats: getStats
  };
}
