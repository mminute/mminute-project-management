pub fn sanitize_directory_name(input: &str) -> String {
    let sanitized = input
        .chars()
        .map(|character| match character {
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' => '-',
            character if character.is_control() => '-',
            character => character,
        })
        .collect::<String>()
        .trim()
        .trim_matches('.')
        .to_string();

    if sanitized.is_empty() {
        "untitled-project".to_string()
    } else {
        sanitized
    }
}

#[cfg(test)]
mod tests {
    use super::sanitize_directory_name;

    #[test]
    fn replaces_invalid_filename_characters() {
        assert_eq!(
            sanitize_directory_name("client: redesign / phase 1"),
            "client- redesign - phase 1"
        );
    }

    #[test]
    fn falls_back_for_empty_names() {
        assert_eq!(sanitize_directory_name("..."), "untitled-project");
    }
}
