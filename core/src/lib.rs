//! Gosha Points — domain core in Rust (compiled to WebAssembly).
//! Mirrors web/js/data.js so results are interchangeable:
//! week math, pair codes, week stats, and the CRDT-ish mergeStates.

#![cfg_attr(target_arch = "wasm32", no_main)]

use serde_json::{json, Map, Value};
use std::collections::HashMap;

// ============================ civil date math ============================
// Howard Hinnant's algorithms — normalize overflow exactly like JS new Date(y, m, d).

fn days_from_civil(y: i64, m: i64, d: i64) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400; // [0, 399]
    let mp = (m + 9) % 12; // Mar=0
    let doy = (153 * mp + 2) / 5 + d - 1; // [0, 365]
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy; // [0, 146096]
    era * 146097 + doe - 719468
}

fn civil_from_days(z: i64) -> (i64, i64, i64) {
    let z = z + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = z - era * 146097; // [0, 146096]
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365; // [0, 399]
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100); // [0, 365]
    let mp = (5 * doy + 2) / 153; // [0, 11]
    let d = doy - (153 * mp + 2) / 5 + 1; // [1, 31]
    let m = if mp < 10 { mp + 3 } else { mp - 9 }; // [1, 12]
    (if m <= 2 { y + 1 } else { y }, m, d)
}

fn parse_key(s: &str) -> Option<(i64, i64, i64)> {
    let parts: Vec<&str> = s.trim().split('-').collect();
    if parts.len() != 3 {
        return None;
    }
    let y = parts[0].parse::<i64>().ok()?;
    let m = parts[1].parse::<i64>().ok()?;
    let d = parts[2].parse::<i64>().ok()?;
    if parts[0].len() != 4 || parts[1].len() != 2 || parts[2].len() != 2 {
        // still normalize like JS: new Date(y, m-1, d) tolerates loose widths
        if parts[0].is_empty() || parts[1].is_empty() || parts[2].is_empty() {
            return None;
        }
    }
    Some((y, m, d))
}

fn fmt_key(y: i64, m: i64, d: i64) -> String {
    format!("{:04}-{:02}-{:02}", y, m, d)
}

fn key_to_z(s: &str) -> Option<i64> {
    let (y, m, d) = parse_key(s)?;
    Some(days_from_civil(y, m, d))
}

fn z_to_key(z: i64) -> String {
    let (y, m, d) = civil_from_days(z);
    fmt_key(y, m, d)
}

/// Monday of the week containing `s` — mirrors data.js getMonday.
pub fn monday_of(s: &str) -> Option<String> {
    let z = key_to_z(s)?;
    // 1970-01-01 was a Thursday: (z + 3) % 7 -> 0 = Monday
    let dow = ((z + 3) % 7 + 7) % 7;
    Some(z_to_key(z - dow))
}

pub fn add_days(s: &str, n: i64) -> Option<String> {
    let z = key_to_z(s)?;
    Some(z_to_key(z + n))
}

pub fn week_dates(week_start: &str) -> Option<Vec<String>> {
    // Mirrors data.js getWeekDates: starts from the given key as-is (no Monday snap).
    let z = key_to_z(week_start)?;
    Some((0..7).map(|i| z_to_key(z + i)).collect())
}

// ============================ pair code ============================
const PAIR_CHARS: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

pub fn pair_code(prefix: &str, seed: u64) -> String {
    // splitmix64 — deterministic per seed, well distributed
    let mut x = seed.wrapping_add(0x9E3779B97F4A7C15);
    let mut next = || {
        x = x.wrapping_add(0x9E3779B97F4A7C15);
        let mut z = x;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58476D1CE4E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D049BB133111EB);
        z ^ (z >> 31)
    };
    let mut code = String::with_capacity(6);
    for _ in 0..6 {
        let idx = (next() % PAIR_CHARS.len() as u64) as usize;
        code.push(PAIR_CHARS[idx] as char);
    }
    if prefix.is_empty() {
        code
    } else {
        format!("{}-{}", prefix, code)
    }
}

// ============================ week stats ============================
pub fn week_stats(entries: &Value, week_start: &str) -> Value {
    let week = match week_dates(week_start) {
        Some(w) => w,
        None => return json!({ "error": "bad week_start" }),
    };
    let set: std::collections::HashSet<&str> = week.iter().map(|s| s.as_str()).collect();
    let arr = match entries.as_array() {
        Some(a) => a,
        None => return json!({ "error": "entries not an array" }),
    };
    let mut total = 0i64;
    let mut earned = 0i64;
    let mut deducted = 0i64;
    let mut by_cat: Map<String, Value> = Map::new();
    let mut by_day: Map<String, Value> = Map::new();
    for d in &week {
        by_day.insert(d.clone(), json!(0));
    }
    let mut active: std::collections::HashSet<String> = std::collections::HashSet::new();
    for e in arr {
        if !e.is_object() {
            continue;
        }
        let date = e.get("date").and_then(|v| v.as_str()).unwrap_or("");
        if !set.contains(date) {
            continue;
        }
        let pts = e.get("pts").and_then(|v| v.as_i64()).unwrap_or(0);
        let cat = e.get("catId").and_then(|v| v.as_str()).unwrap_or("").to_string();
        total += pts;
        if pts >= 0 {
            earned += pts;
        } else {
            deducted += -pts;
        }
        let c = by_cat.entry(cat.clone()).or_insert(json!(0));
        *c = json!(c.as_i64().unwrap_or(0) + pts);
        let dv = by_day.get_mut(date);
        if let Some(v) = dv {
            *v = json!(v.as_i64().unwrap_or(0) + pts);
        }
        active.insert(date.to_string());
    }
    json!({
        "week": week,
        "total": total,
        "earned": earned,
        "deducted": deducted,
        "byCat": Value::Object(by_cat),
        "byDay": Value::Object(by_day),
        "activeDays": active.len()
    })
}

// ============================ merge ============================
fn ts(v: &Value) -> i64 {
    v.get("updatedAt")
        .or_else(|| v.get("createdAt"))
        .and_then(|x| x.as_i64())
        .unwrap_or(0)
}

/// Mirrors data.js mergeById: newest updatedAt/createdAt wins; ties prefer remote.
fn merge_by_id(local: Option<&Vec<Value>>, remote: Option<&Vec<Value>>) -> Vec<Value> {
    let mut out: Vec<Value> = Vec::new();
    let mut index: HashMap<String, usize> = HashMap::new();
    let put = |out: &mut Vec<Value>, index: &mut HashMap<String, usize>, item: &Value| {
        if !item.is_object() {
            return;
        }
        let id = match item.get("id").and_then(|v| v.as_str()) {
            Some(s) => s.to_string(),
            None => return,
        };
        let t = ts(item);
        match index.get(&id) {
            Some(&i) => {
                if t >= ts(&out[i]) {
                    out[i] = item.clone();
                }
            }
            None => {
                index.insert(id, out.len());
                out.push(item.clone());
            }
        }
    };
    if let Some(a) = local {
        for item in a {
            put(&mut out, &mut index, item);
        }
    }
    if let Some(b) = remote {
        for item in b {
            put(&mut out, &mut index, item);
        }
    }
    out
}

/// Keyed last-write-wins maps (goalChecks, taskCompletions, weekPlans, aiUsage, aiInsights, adhdReports, pipUsage).
fn merge_lww_map(local: Option<&Value>, remote: Option<&Value>) -> Value {
    let mut out = match (local, remote) {
        (Some(l), Some(_)) => l.clone(),
        (Some(l), None) => return l.clone(),
        (None, Some(r)) => return r.clone(),
        (None, None) => return json!({}),
    };
    if let (Some(lm), Some(rm)) = (out.as_object_mut(), remote.and_then(|r| r.as_object())) {
        for (k, v) in rm {
            let replace = match lm.get(k) {
                None => true,
                Some(prev) => ts(v) >= ts(prev),
            };
            if replace {
                lm.insert(k.clone(), v.clone());
            }
        }
    }
    out
}

fn merge_by_updated(local: &Value, remote: &Value) -> Value {
    let l = local.get("updatedAt").and_then(|v| v.as_i64()).unwrap_or(0);
    let r = remote.get("updatedAt").and_then(|v| v.as_i64()).unwrap_or(0);
    if r > l {
        remote.clone()
    } else {
        local.clone()
    }
}

fn side_updated(v: &Value, side: &str) -> i64 {
    v.get(&format!("{}UpdatedAt", side))
        .and_then(|x| x.as_i64())
        .unwrap_or(0)
}

fn or_str(v: &Value, a: &str, b: &str) -> String {
    let x = v.get(a).and_then(|x| x.as_str()).unwrap_or("");
    if !x.is_empty() {
        return x.to_string();
    }
    v.get(b).and_then(|x| x.as_str()).unwrap_or("").to_string()
}

/// Mirrors data.js mergeStates (full state merge).
pub fn merge_states(local: &Value, remote: &Value) -> Value {
    if !local.is_object() {
        return remote.clone();
    }
    if !remote.is_object() {
        return local.clone();
    }

    let profile = merge_by_updated(
        local.get("profile").unwrap_or(&Value::Null),
        remote.get("profile").unwrap_or(&Value::Null),
    );

    let lp = local.get("pairing").cloned().unwrap_or_else(|| json!({}));
    let rp = remote.get("pairing").cloned().unwrap_or_else(|| json!({}));
    let mom_newer = side_updated(&rp, "mother") > side_updated(&lp, "mother");
    let dad_newer = side_updated(&rp, "father") > side_updated(&lp, "father");
    let son_newer = side_updated(&rp, "son") > side_updated(&lp, "son");
    let pick = |newer: bool, a: &Value, b: &Value, k: &str| -> Value {
        let (first, second) = if newer { (b, a) } else { (a, b) };
        let f = first.get(k).cloned().unwrap_or(Value::Null);
        if !f.is_null() && f != Value::Null && !(f.is_string() && f.as_str().unwrap_or("").is_empty())
        {
            f
        } else {
            second.get(k).cloned().unwrap_or(Value::Null)
        }
    };
    let mut pairing = Map::new();
    pairing.insert(
        "motherCode".into(),
        if mom_newer {
            pick(mom_newer, &lp, &rp, "motherCode")
        } else {
            json!(or_str(&lp, "motherCode", "motherCode"))
        },
    );
    pairing.insert("motherName".into(), pick(mom_newer, &lp, &rp, "motherName"));
    pairing.insert("fatherCode".into(), pick(dad_newer, &lp, &rp, "fatherCode"));
    pairing.insert("fatherName".into(), pick(dad_newer, &lp, &rp, "fatherName"));
    let fcm = if dad_newer {
        rp.get("fatherCanManage").and_then(|v| v.as_bool()).unwrap_or(true)
    } else {
        lp.get("fatherCanManage").and_then(|v| v.as_bool()).unwrap_or(true)
    };
    pairing.insert("fatherCanManage".into(), json!(fcm));
    pairing.insert("sonCode".into(), pick(son_newer, &lp, &rp, "sonCode"));
    pairing.insert("sonName".into(), pick(son_newer, &lp, &rp, "sonName"));
    pairing.insert(
        "motherUpdatedAt".into(),
        json!(side_updated(&lp, "mother").max(side_updated(&rp, "mother"))),
    );
    pairing.insert(
        "fatherUpdatedAt".into(),
        json!(side_updated(&lp, "father").max(side_updated(&rp, "father"))),
    );
    pairing.insert(
        "sonUpdatedAt".into(),
        json!(side_updated(&lp, "son").max(side_updated(&rp, "son"))),
    );

    let mut ai_key_ring = Map::new();
    if let Some(l) = local.get("aiKeyRing").and_then(|v| v.as_object()) {
        for (k, v) in l {
            ai_key_ring.insert(k.clone(), v.clone());
        }
    }
    if let Some(r) = remote.get("aiKeyRing").and_then(|v| v.as_object()) {
        for (k, v) in r {
            ai_key_ring.insert(k.clone(), v.clone());
        }
    }

    let ai_config = {
        let l = local.get("aiConfig").cloned().unwrap_or_else(|| json!({}));
        let r = remote.get("aiConfig").cloned().unwrap_or_else(|| json!({}));
        let chosen = merge_by_updated(&l, &r);
        if chosen.as_object().map(|m| !m.is_empty()).unwrap_or(false) {
            chosen
        } else if !l.as_object().map(|m| m.is_empty()).unwrap_or(true) {
            l
        } else {
            r
        }
    };

    let upd = local
        .get("updatedAt")
        .and_then(|v| v.as_i64())
        .unwrap_or(0)
        .max(remote.get("updatedAt").and_then(|v| v.as_i64()).unwrap_or(0));

    let arr = |k: &str| merge_by_id(local.get(k).and_then(|v| v.as_array()), remote.get(k).and_then(|v| v.as_array()));

    json!({
        "schemaVersion": 1,
        "updatedAt": upd,
        "profile": if profile.is_null() { json!({"childName": {"en": "Gosha", "ru": "Гоша"}, "weeklyTarget": 100, "updatedAt": 0}) } else { profile },
        "pairing": Value::Object(pairing),
        "categories": arr("categories"),
        "presets": arr("presets"),
        "goals": arr("goals"),
        "tasks": arr("tasks"),
        "rewards": arr("rewards"),
        "goalChecks": merge_lww_map(local.get("goalChecks"), remote.get("goalChecks")),
        "taskCompletions": merge_lww_map(local.get("taskCompletions"), remote.get("taskCompletions")),
        "weekPlans": merge_lww_map(local.get("weekPlans"), remote.get("weekPlans")),
        "entries": arr("entries"),
        "redemptions": arr("redemptions"),
        "messages": arr("messages"),
        "requests": arr("requests"),
        "aiConfig": ai_config,
        "aiProviders": arr("aiProviders"),
        "aiSessions": arr("aiSessions"),
        "aiUsage": merge_lww_map(local.get("aiUsage"), remote.get("aiUsage")),
        "aiInsights": merge_lww_map(local.get("aiInsights"), remote.get("aiInsights")),
        "adhdLogs": arr("adhdLogs"),
        "adhdReports": merge_lww_map(local.get("adhdReports"), remote.get("adhdReports")),
        "pipUsage": merge_lww_map(local.get("pipUsage"), remote.get("pipUsage")),
        "aiKeyRing": Value::Object(ai_key_ring)
    })
}

// ============================ wasm ABI ============================
// Strings cross as (ptr, len). Results are packed into one i64: (ptr << 32) | len.

use std::os::raw::{c_char, c_int};

fn pack(s: String) -> i64 {
    let mut bytes = s.into_bytes();
    let len = bytes.len() as u32;
    let ptr = bytes.as_mut_ptr() as u32;
    std::mem::forget(bytes);
    (((ptr as u64) << 32) | (len as u64)) as i64
}

unsafe fn take_input(ptr: c_int, len: c_int) -> String {
    if ptr == 0 || len <= 0 {
        return String::new();
    }
    let bytes = Vec::from_raw_parts(ptr as *mut u8, len as usize, len as usize);
    String::from_utf8_lossy(&bytes).into_owned()
}

fn pack_result<T: FnOnce() -> Option<String>>(f: T) -> i64 {
    match std::panic::catch_unwind(std::panic::AssertUnwindSafe(f)) {
        Ok(Some(s)) => pack(s),
        Ok(None) => pack(json!({ "error": "bad input" }).to_string()),
        Err(_) => pack(json!({ "error": "panic" }).to_string()),
    }
}

#[no_mangle]
pub extern "C" fn gosha_alloc(len: c_int) -> c_int {
    if len <= 0 {
        return 0;
    }
    let vec = vec![0u8; len as usize];
    Box::into_raw(vec.into_boxed_slice()) as *mut u8 as c_int
}

#[no_mangle]
pub extern "C" fn gosha_free(ptr: c_int, len: c_int) {
    if ptr == 0 || len <= 0 {
        return;
    }
    unsafe {
        drop(Vec::from_raw_parts(ptr as *mut u8, len as usize, len as usize));
    }
}

#[no_mangle]
pub extern "C" fn gosha_version() -> c_int {
    30100 // v3.1.0
}

#[no_mangle]
pub extern "C" fn gosha_monday(ptr: c_int, len: c_int) -> i64 {
    let input = unsafe { take_input(ptr, len) };
    pack_result(|| monday_of(&input))
}

#[no_mangle]
pub extern "C" fn gosha_add_days(ptr: c_int, len: c_int, n: c_int) -> i64 {
    let input = unsafe { take_input(ptr, len) };
    pack_result(|| add_days(&input, n as i64))
}

#[no_mangle]
pub extern "C" fn gosha_week_dates(ptr: c_int, len: c_int) -> i64 {
    let input = unsafe { take_input(ptr, len) };
    pack_result(|| week_dates(&input).map(|v| serde_json::to_string(&v).unwrap_or_default()))
}

#[no_mangle]
pub extern "C" fn gosha_pair_code(ptr: c_int, len: c_int, seed: i64) -> i64 {
    let input = unsafe { take_input(ptr, len) };
    pack_result(|| Some(pair_code(&input, seed as u64)))
}

#[no_mangle]
pub extern "C" fn gosha_week_stats(e_ptr: c_int, e_len: c_int, w_ptr: c_int, w_len: c_int) -> i64 {
    let entries = unsafe { take_input(e_ptr, e_len) };
    let week = unsafe { take_input(w_ptr, w_len) };
    pack_result(|| {
        let e: Value = serde_json::from_str(&entries).ok()?;
        Some(week_stats(&e, &week).to_string())
    })
}

#[no_mangle]
pub extern "C" fn gosha_merge_states(a_ptr: c_int, a_len: c_int, b_ptr: c_int, b_len: c_int) -> i64 {
    let local = unsafe { take_input(a_ptr, a_len) };
    let remote = unsafe { take_input(b_ptr, b_len) };
    pack_result(|| {
        let l: Value = serde_json::from_str(&local).ok()?;
        let r: Value = serde_json::from_str(&remote).ok()?;
        Some(merge_states(&l, &r).to_string())
    })
}

// cdylib for wasm needs no main; rlib tests run on host.
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn monday_matches_js() {
        // 2026-12-22 is a Tuesday -> Monday is 2026-12-21
        assert_eq!(monday_of("2026-12-22").unwrap(), "2026-12-21");
        assert_eq!(monday_of("2026-12-21").unwrap(), "2026-12-21");
        assert_eq!(monday_of("2026-12-27").unwrap(), "2026-12-21"); // Sunday
        assert_eq!(monday_of("2026-12-28").unwrap(), "2026-12-28"); // Monday
        assert_eq!(monday_of("1970-01-01").unwrap(), "1969-12-29"); // Thursday
        assert!(monday_of("nope").is_none());
    }

    #[test]
    fn add_days_normalizes_like_js() {
        assert_eq!(add_days("2026-01-31", 1).unwrap(), "2026-02-01");
        assert_eq!(add_days("2026-02-28", 1).unwrap(), "2026-03-01"); // 2026 not leap
        // JS new Date(2026, 1, 30) -> Mar 2 2026
        assert_eq!(add_days("2026-02-30", 0).unwrap(), "2026-03-02");
        assert_eq!(add_days("2026-12-31", 1).unwrap(), "2027-01-01");
        assert_eq!(add_days("2026-03-01", -1).unwrap(), "2026-02-28");
        // leap year
        assert_eq!(add_days("2028-02-28", 1).unwrap(), "2028-02-29");
    }

    #[test]
    fn week_dates_seven() {
        // data.js getWeekDates starts from the given key as-is (no Monday snap)
        let w = week_dates("2026-12-22").unwrap();
        assert_eq!(w.len(), 7);
        assert_eq!(w[0], "2026-12-22");
        assert_eq!(w[6], "2026-12-28");
        let m = week_dates("2026-12-21").unwrap();
        assert_eq!(m[0], "2026-12-21");
        assert_eq!(m[6], "2026-12-27");
    }

    #[test]
    fn pair_code_shape() {
        let c = pair_code("M", 42);
        assert!(c.starts_with("M-"));
        assert_eq!(c.len(), 8);
        let body = &c[2..];
        assert!(body.chars().all(|ch| PAIR_CHARS.contains(&(ch as u8))));
        // ambiguous chars excluded
        assert!(!body.contains('0') && !body.contains('O') && !body.contains('1') && !body.contains('I'));
    }

    #[test]
    fn week_stats_math() {
        let entries = json!([
            { "date": "2026-12-21", "pts": 10, "catId": "homework" },
            { "date": "2026-12-21", "pts": -5, "catId": "listening" },
            { "date": "2026-12-22", "pts": 5, "catId": "homework" },
            { "date": "2026-12-10", "pts": 99, "catId": "other" }, // outside week
            { "date": "2026-12-23", "pts": 3, "catId": "other" }
        ]);
        let s = week_stats(&entries, "2026-12-21");
        assert_eq!(s["total"].as_i64(), Some(13));
        assert_eq!(s["earned"].as_i64(), Some(18));
        assert_eq!(s["deducted"].as_i64(), Some(5));
        assert_eq!(s["byCat"]["homework"].as_i64(), Some(15));
        assert_eq!(s["byDay"]["2026-12-21"].as_i64(), Some(5));
        assert_eq!(s["activeDays"].as_u64(), Some(3));
    }

    #[test]
    fn merge_prefers_newer_and_remote_on_tie() {
        let local = json!({
            "updatedAt": 10,
            "entries": [
                { "id": "e1", "pts": 1, "updatedAt": 5 },
                { "id": "e2", "pts": 2, "updatedAt": 6 }
            ],
            "goalChecks": { "k1": { "done": true, "updatedAt": 1 } }
        });
        let remote = json!({
            "updatedAt": 20,
            "entries": [
                { "id": "e1", "pts": 99, "updatedAt": 7 }, // newer -> wins
                { "id": "e2", "pts": 2, "updatedAt": 6 },  // tie -> remote wins (same content)
                { "id": "e3", "pts": 3, "updatedAt": 8 }   // only remote
            ],
            "goalChecks": { "k1": { "done": false, "updatedAt": 2 } } // newer -> replaces
        });
        let m = merge_states(&local, &remote);
        let entries = m["entries"].as_array().unwrap();
        assert_eq!(entries.len(), 3);
        let e1 = entries.iter().find(|e| e["id"] == "e1").unwrap();
        assert_eq!(e1["pts"].as_i64(), Some(99));
        assert_eq!(m["updatedAt"].as_i64(), Some(20));
        assert_eq!(m["goalChecks"]["k1"]["done"].as_bool(), Some(false));
    }

    #[test]
    fn merge_pairing_per_side() {
        let local = json!({
            "pairing": {
                "motherCode": "M-AAAAAA", "motherName": "Mom", "motherUpdatedAt": 10,
                "sonCode": "", "sonName": "", "sonUpdatedAt": 1,
                "fatherCanManage": true, "fatherUpdatedAt": 0
            }
        });
        let remote = json!({
            "pairing": {
                "motherCode": "M-OLD", "motherName": "Old", "motherUpdatedAt": 5,
                "sonCode": "S-BBBBBB", "sonName": "Gosha", "sonUpdatedAt": 99,
                "fatherCanManage": false, "fatherUpdatedAt": 99
            }
        });
        let m = merge_states(&local, &remote);
        let p = &m["pairing"];
        // mom: local newer (10 > 5)
        assert_eq!(p["motherCode"].as_str(), Some("M-AAAAAA"));
        // son: remote newer
        assert_eq!(p["sonCode"].as_str(), Some("S-BBBBBB"));
        assert_eq!(p["fatherCanManage"].as_bool(), Some(false));
        assert_eq!(p["sonUpdatedAt"].as_i64(), Some(99));
    }

    #[test]
    fn merge_key_ring_union_and_config_lww() {
        let local = json!({
            "aiKeyRing": { "p1": "key-a" },
            "aiConfig": { "kidDailyLimit": 10, "updatedAt": 1 }
        });
        let remote = json!({
            "aiKeyRing": { "p2": "key-b" },
            "aiConfig": { "kidDailyLimit": 40, "updatedAt": 5 }
        });
        let m = merge_states(&local, &remote);
        assert_eq!(m["aiKeyRing"]["p1"].as_str(), Some("key-a"));
        assert_eq!(m["aiKeyRing"]["p2"].as_str(), Some("key-b"));
        assert_eq!(m["aiConfig"]["kidDailyLimit"].as_i64(), Some(40));
    }
}
