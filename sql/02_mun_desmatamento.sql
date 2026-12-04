SELECT
    dados.ano as ano,
    dados.id_municipio AS id_municipio,
    diretorio_id_municipio.nome AS id_municipio_nome,
    dados.bioma as bioma,
    dados.area_total as area_total,
    dados.desmatado as desmatado,
    dados.vegetacao_natural as vegetacao_natural,
    dados.nao_vegetacao_natural as nao_vegetacao_natural,
    dados.hidrografia as hidrografia
FROM `basedosdados.br_inpe_prodes.municipio_bioma` AS dados
LEFT JOIN (SELECT DISTINCT id_municipio,nome  FROM `basedosdados.br_bd_diretorios_brasil.municipio`) AS diretorio_id_municipio
    ON dados.id_municipio = diretorio_id_municipio.id_municipio
WHERE dados.ano BETWEEN {ano_inicio} AND {ano_fim}