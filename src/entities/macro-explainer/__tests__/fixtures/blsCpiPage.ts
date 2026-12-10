/** BLS CPI 소개 페이지와 같은 모양의 HTML(제목·스크립트·스타일·메뉴·main·푸터). 소스 줄 접힘이 있다. */
export const BLS_CPI_PAGE = `<!doctype html>
<html lang="en">
    <head>
        <meta charset="utf-8" />
        <title>
            Consumer Price Index (CPI) &amp; Overview : U.S. Bureau of Labor
            Statistics
        </title>
        <script>
            var tracking = 'The CPI is a lie';
        </script>
        <style>
            .x {
                color: red;
            }
        </style>
    </head>
    <body>
        <nav>
            <ul>
                <li><a href="/">Home</a></li>
                <li><a href="/cpi/">Menu item that must not appear</a></li>
            </ul>
        </nav>
        <div id="skip">Skip to content that is outside main</div>
        <main id="bls-main">
            <!-- internal comment must vanish -->
            <h1>Consumer Price Index</h1>
            <p>
                The Consumer Price Index (CPI) is a measure of the average
                change over time in the prices paid by urban consumers for a
                market basket of consumer goods and services.
            </p>
            <p>
                Indexes are available for the U.S. and various geographic
                areas.<br />Average price data for select utility, automotive
                fuel, and food items are also available.
            </p>
            <ul>
                <li>
                    CPI for All Urban Consumers (CPI-U) &mdash; covers about 93
                    percent of the U.S. population.
                </li>
                <li>
                    CPI for Urban Wage Earners and Clerical Workers
                    (CPI-W)&nbsp;covers 29 percent.
                </li>
            </ul>
            <table>
                <tr>
                    <td>Weights&#160;updated</td>
                    <td>&#x32;025</td>
                </tr>
            </table>
            <script>
                document.write('tracker inside main');
            </script>
        </main>
        <footer>Footer links that must not appear</footer>
    </body>
</html>
`;
