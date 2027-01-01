# Publicação no GitHub Pages

Objetivo e critério de conclusão da configuração — publicar a edição portátil após os testes unitários de cada push na `main`, sem versionar `dist/`.

- [x] Ativar o Pages com origem no GitHub Actions pela API.
- [x] Limitar os testes do [workflow](../../.github/workflows/check.yml) à categoria `unit` e a publicação aos pushes na `main`.
- [x] Validar localmente as seis suítes unitárias, a formatação do workflow e a montagem portátil de 32.389.562 bytes.

Configuração concluída. A próxima verificação após o push é comparar o HTML servido com o arquivo gerado. Consulte a [arquitetura](../tecnica/arquitetura.md#publicação-no-github-pages) para entender as permissões e a ordem de publicação.
