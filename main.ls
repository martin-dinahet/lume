fn return_if_even(x: Number) -> Number ? {
    if x % 2 == 0 return Some(x);

    return None;
}

fn main() -> Void {
    let x = match return_if_even(3) {
        value => value,
        None => 0,
    };

    print(x);
}
