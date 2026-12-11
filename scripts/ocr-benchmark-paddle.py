"""Run a local PaddleOCR baseline against synthetic, non-sensitive images."""
import argparse
import json
import sys
import time
from pathlib import Path

from paddleocr import PaddleOCR


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('image_dir')
    parser.add_argument('output')
    parser.add_argument('--detector', choices=('mobile', 'server'), default='mobile')
    args = parser.parse_args()
    started = time.perf_counter()
    engine = PaddleOCR(device='cpu',
                       text_detection_model_name=f'PP-OCRv5_{args.detector}_det',
                       text_recognition_model_name='latin_PP-OCRv5_mobile_rec',
                       use_doc_orientation_classify=False, use_doc_unwarping=False,
                       use_textline_orientation=False)
    startup_ms = round((time.perf_counter() - started) * 1000)
    records = []
    for image in sorted(Path(args.image_dir).glob('*.png')):
        started = time.perf_counter()
        try:
            pages = list(engine.predict(str(image)))
            text = '\n'.join(line for page in pages for line in page.get('rec_texts', []))
            records.append({'id': image.stem, 'text': text,
                            'durationMs': round((time.perf_counter() - started) * 1000)})
        except Exception as exc:
            records.append({'id': image.stem, 'error': type(exc).__name__,
                            'durationMs': round((time.perf_counter() - started) * 1000)})
        print(f"Paddle fixture {image.stem}: {records[-1]['durationMs']} ms", file=sys.stderr, flush=True)
    Path(args.output).write_text(json.dumps({'startupMs': startup_ms, 'detector': args.detector, 'records': records}), encoding='utf-8')


if __name__ == '__main__':
    main()
