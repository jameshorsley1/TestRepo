function multiply() {
  const values = ['num1', 'num2', 'num3']
    .map(id => document.getElementById(id).value)
    .filter(value => value !== '')
    .map(parseFloat);
  const resultEl = document.getElementById('result');

  if (values.length === 0 || values.some(isNaN)) {
    resultEl.textContent = 'Please enter at least one valid number.';
    return;
  }

  const product = values.reduce((acc, value) => acc * value, 1);
  resultEl.textContent = `Result: ${product}`;
}
