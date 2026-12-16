# Makefile — Automação do Fact Sheet Executivo PICD (LaTeX + Dados + Gráficos)
#
# Exemplos de uso a partir de fact_sheet/ ou da raiz com `make -C fact_sheet ...`:
#   make sync      -> atualiza snapshot.json, metrics.tex e tables/*.tex
#   make charts    -> regenera gráficos vetoriais (.pdf + .png)
#   make pdf       -> executa pipeline completo (dados + gráficos + LaTeX + validação 2 págs.)
#   make preview   -> compila PDF e gera output/preview-1.png e preview-2.png
#   make publish   -> compila e publica em front/public/docs/fact_sheet_picd.pdf
#   make check     -> verifica se data/generated/snapshot.json está alinhado aos dados atuais
#   make clean     -> remove auxiliares de compilação em build/

PYTHON ?= python3

.PHONY: all sync charts pdf preview publish check clean

all: pdf

sync:
	$(PYTHON) scripts/sync_data.py

charts:
	$(PYTHON) scripts/generate_charts.py

pdf:
	$(PYTHON) scripts/build.py

preview:
	$(PYTHON) scripts/build.py --preview

publish:
	$(PYTHON) scripts/build.py --publish --require-latex

check:
	$(PYTHON) scripts/sync_data.py --check

clean:
	rm -f build/*.aux build/*.log build/*.out build/*.fls build/*.fdb_latexmk \
	      build/*.synctex.gz build/*.toc build/*.xdv build/*.pdf output/preview-*.png
