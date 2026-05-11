$(function() {

  // Evitar zoom en inputs en móvil (mantener tamaño de fuente mínimo)
  $(".input input").css("font-size", "16px");

  $(".input input").focus(function() {
    $(this).parent(".input").each(function() {
      $("label", this).css({
        "line-height": "18px",
        "font-size": "18px",
        "font-weight": "100",
        "top": "0px"
      });
      $(".spin", this).css({
        "width": "100%"
      });
    });
  }).blur(function() {
    $(".spin").css({
      "width": "0px"
    });
    if ($(this).val() == "") {
      $(this).parent(".input").each(function() {
        $("label", this).css({
          "line-height": "60px",
          "font-size": "24px",
          "font-weight": "300",
          "top": "10px"
        });
      });
    }
  });

  $(".button").click(function(e) {
    var pX = e.pageX,
        pY = e.pageY,
        oX = parseInt($(this).offset().left),
        oY = parseInt($(this).offset().top);

    // Determinar tamaño del efecto según ancho de pantalla
    var isMobile = window.innerWidth <= 768;
    var rippleSize = isMobile ? "300px" : "500px";
    var rippleOffset = isMobile ? "-150px" : "-250px";

    $(this).append('<span class="click-efect x-' + oX + ' y-' + oY + '" style="margin-left:' + (pX - oX) + 'px;margin-top:' + (pY - oY) + 'px;"></span>');
    $('.x-' + oX + '.y-' + oY + '').animate({
      "width": rippleSize,
      "height": rippleSize,
      "top": rippleOffset,
      "left": rippleOffset,
    }, 600);
    $("button", this).addClass('active');
  });

  $(".alt-2").click(function() {
    if (!$(this).hasClass('material-button')) {
      $(".shape").css({
        "width": "100%",
        "height": "100%",
        "transform": "rotate(0deg)"
      });
      setTimeout(function() {
        $(".overbox").css({
          "overflow": "initial"
        });
      }, 600);
      $(this).animate({
        "width": "140px",
        "height": "140px"
      }, 500, function() {
        $(".box").removeClass("back");
        $(this).removeClass('active');
      });
      $(".overbox .title").fadeOut(300);
      $(".overbox .input").fadeOut(300);
      $(".overbox .button").fadeOut(300);
      $(".alt-2").addClass('material-buton');
    }
  });

  $(".material-button").click(function() {
    if ($(this).hasClass('material-button')) {
      setTimeout(function() {
        $(".overbox").css({
          "overflow": "hidden"
        });
        $(".box").addClass("back");
      }, 200);
      $(this).addClass('active').animate({
        "width": "700px",
        "height": "700px"
      });
      setTimeout(function() {
        $(".shape").css({
          "width": "50%",
          "height": "50%",
          "transform": "rotate(45deg)"
        });
        $(".overbox .title").fadeIn(300);
        $(".overbox .input").fadeIn(300);
        $(".overbox .button").fadeIn(300);
      }, 700);
      $(this).removeClass('material-button');
    }
    if ($(".alt-2").hasClass('material-buton')) {
      $(".alt-2").removeClass('material-buton');
      $(".alt-2").addClass('material-button');
    }
  });

});