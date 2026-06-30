use std::fs;
use std::io;
use std::path::Path;

pub fn write_string_atomically(path: &Path, contents: &str) -> io::Result<()> {
    let temporary_path = path.with_extension("tmp");
    fs::write(&temporary_path, contents)?;
    fs::rename(temporary_path, path)
}
