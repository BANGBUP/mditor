use crate::portable::DataLocation;
use crate::scope::AccessScope;
use crate::settings::Settings;
use crate::watcher::DocWatcher;
use std::sync::{Arc, Mutex};

pub struct AppState {
    pub open_docs: crate::open_docs::OpenDocs,
    pub scope: AccessScope,
    pub location: DataLocation,
    pub watcher: Arc<DocWatcher>,
    pub settings: Mutex<Settings>,
}
