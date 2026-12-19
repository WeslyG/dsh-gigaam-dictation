# Сторонние компоненты

Код извлечения признаков и декодирования основан на открытом конвейере [Moonbox GigaAM v4 ONNX](https://huggingface.co/moonbox-dev/GigaAM-v4-ONNX) для модели [GigaAM](https://github.com/salute-developers/GigaAM). Ни веса, ни библиотеки среды исполнения не входят в npm-архив.

В каталог выбранной модели загружается её лицензия MIT. Устанавливаемые отдельно [ONNX Runtime](https://github.com/microsoft/onnxruntime), [NumPy](https://numpy.org/), [SentencePiece](https://github.com/google/sentencepiece) и компоненты NVIDIA распространяются на условиях их правообладателей. Файлы лицензий сохраняются в дистрибутивах библиотек.

При установке библиотек через SOCKS5 и SOCKS5H плагин временно загружает [PySocks 1.7.1](https://pypi.org/project/PySocks/1.7.1/). После установки временные файлы удаляются.

## Уведомление из сборки Moonbox

MIT License

Copyright (c) 2026 Giga

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
