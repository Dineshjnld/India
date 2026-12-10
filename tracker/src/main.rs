//! Discover open hackathons, validate source records, resolve city-level locations,
//! and atomically publish a reusable snapshot for the map.
use chrono::{DateTime, Utc};
use serde_json::{json, Value};
use std::{collections::HashSet, env, error::Error, fs, path::PathBuf, process::Command};

fn city_point(city: &str) -> Option<[f64; 2]> {
    match city.trim().to_lowercase().as_str() {
        "jodhpur" => Some([26.24,73.02]), "bhimavaram"=>Some([16.54,81.52]),
        "peddapuram"=>Some([17.08,82.14]), "ujjain"=>Some([23.18,75.79]),
        "kolkata"=>Some([22.57,88.36]), "coimbatore"=>Some([11.02,76.96]),
        "bengaluru"|"bangalore"=>Some([12.97,77.59]), "hyderabad"=>Some([17.39,78.49]),
        "chennai"=>Some([13.08,80.27]), "pune"=>Some([18.52,73.86]),
        "mumbai"=>Some([19.08,72.88]), "new delhi"|"delhi"=>Some([28.61,77.21]),
        "visakhapatnam"=>Some([17.69,83.22]), "vijayawada"=>Some([16.51,80.65]),
        "tirupati"=>Some([13.63,79.42]), "amaravati"=>Some([16.52,80.51]),
        "guntur"=>Some([16.31,80.44]), "kakinada"=>Some([16.99,82.25]),
        "jaipur"=>Some([26.91,75.79]), "lucknow"=>Some([26.85,80.95]),
        "ahmedabad"=>Some([23.02,72.57]), "bhubaneswar"=>Some([20.30,85.82]),
        _=>None,
    }
}

fn text<'a>(record:&'a Value,key:&str)-> &'a str {record[key].as_str().unwrap_or("").trim()}

fn normalize(r:&Value,now:DateTime<Utc>)->Option<Value> {
    let url=text(r,"seo_url");
    let title=text(r,"title");
    let mode=text(r,"region");
    let end=DateTime::parse_from_rfc3339(text(r,"end_date")).ok()?;
    if r["regn_open"].as_i64()!=Some(1) || end<=now || !url.starts_with("https://unstop.com/hackathons/")
        || title.is_empty() || title.to_lowercase().contains("sample listing") {return None;}
    let address=&r["address_with_country_logo"];
    let city=text(address,"city");
    let india=address["country"]["alpha_2"].as_str().unwrap_or("").eq_ignore_ascii_case("in");
    if mode!="online" && !india {return None;}
    let point=if mode=="online" { None } else {city_point(city)};
    Some(json!({"title":title,"url":url,"mode":mode,"city":city,"state":text(address,"state"),
        "point":point,"end":end.to_rfc3339(),"host":text(&r["organisation"],"name")}))
}

fn main()->Result<(),Box<dyn Error>> {
    let path=PathBuf::from(env::args().nth(1).unwrap_or("web/hackathon-map.json".into()));
    let now=Utc::now();
    let mut events=Vec::new();
    let mut visited=HashSet::new();
    let mut reviewed=0;
    for page in 1..=3 {
        let url=format!("https://unstop.com/api/public/opportunity/search-result?opportunity=hackathons&page={page}&per_page=40");
        let output=Command::new("curl").args(["-fsSL","--retry","2","--max-time","25",&url]).output()?;
        if !output.status.success(){return Err("source fetch failed; previous snapshot retained".into());}
        let response:Value=serde_json::from_slice(&output.stdout)?;
        let rows=response["data"]["data"].as_array().ok_or("unexpected source schema")?;
        for row in rows {
            reviewed+=1;
            if let Some(event)=normalize(row,now) {
                if visited.insert(text(&event,"url").to_owned()){events.push(event);}
            }
        }
        if rows.is_empty() || response["data"]["last_page"].as_u64().unwrap_or(0)<=page {break;}
    }
    events.sort_by_key(|e|text(e,"end").to_string());
    let snapshot=json!({"checked":now.to_rfc3339(),"source":"Unstop","reviewed":reviewed,"events":events});
    let tmp=path.with_extension("tmp");
    fs::write(&tmp,serde_json::to_vec(&snapshot)?)?;
    fs::rename(tmp,path)?;
    Ok(())
}
